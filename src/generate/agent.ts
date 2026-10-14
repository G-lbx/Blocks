/**
 * The builder: one conversation, one tool loop, five tools.
 *
 * A turn runs the model with the tools until a tool ends it: `ask_user` (a question for
 * the person), a passing `submit_application` (an application is built), or a failing one
 * with no submissions left (an honest failure, with the draft kept). There is no planner
 * and no second pipeline; the repair cycle is the model calling `submit_application`
 * again with the errors in front of it.
 *
 * Two behaviours of the current model shaped this file. Forced tool choice aborts on this
 * endpoint, so tool choice is always `auto`. And a turn can end with prose and no tool
 * call, so such a turn gets one reminder and one retry before it is reported as a failure.
 */

import { generateText, stepCountIs, type LanguageModel, type ModelMessage } from 'ai';
import { buildSystemPrompt } from './prompt.ts';
import { makeTools, newBuildSession, type BuildSession, type BuilderDeps } from './tools.ts';
import { ProgressReporter, type ProgressEvent } from './progress.ts';

/** Model calls allowed in one turn: discovery, a few submissions, and room to ask. */
export const MAX_STEPS_PER_TURN = 14;

const NUDGE = 'Continue by calling one of your tools: ask_user to ask the person something, or submit_application with the complete application.';

export type Conversation = {
  id: string;
  messages: ModelMessage[];
  session: BuildSession;
  /** Set once an application exists; follow-up messages change it. */
  current?: { appId: string; document: unknown };
};

export type TurnResult =
  | { kind: 'question'; questions: string[]; acceptsFile: boolean }
  | { kind: 'built'; appId: string; name: string; description: string }
  | { kind: 'failed'; reason: 'budget' | 'stalled' | 'silent' | 'error'; summary: string; draft?: unknown; errors?: unknown[] };

export function newConversation(id: string): Conversation {
  return { id, messages: [], session: newBuildSession() };
}

export async function runTurn(
  conv: Conversation,
  userText: string,
  opts: {
    model: LanguageModel; deps: BuilderDeps; today: string; onEvent?: (e: ProgressEvent) => void; signal?: AbortSignal;
    /** Extra request settings for the model's endpoint, e.g. switching its hidden reasoning off. */
    providerOptions?: Record<string, Record<string, unknown>>;
  },
): Promise<TurnResult> {
  const progress = new ProgressReporter(opts.onEvent ?? (() => {}));
  progress.stage('understand');

  // A new request after a finished build starts a fresh repair budget.
  if (conv.session.outcome && conv.session.outcome.kind !== 'question') {
    conv.session = { ...newBuildSession(), questionsAsked: conv.session.questionsAsked };
  }
  conv.session.outcome = undefined;
  conv.messages.push({ role: 'user', content: userText });

  const tools = makeTools(conv.session, opts.deps, (s) => progress.stage(s));
  const system = buildSystemPrompt({
    today: opts.today,
    currentDocument: conv.current?.document,
    catalogue: opts.deps.listDatasets().map(({ id, name, notes }) => ({ id, name, notes })),
  });

  try {
    for (let attempt = 0; attempt < 2; attempt++) {
      const result = await generateText({
        model: opts.model,
        system,
        messages: conv.messages,
        tools,
        toolChoice: 'auto',
        stopWhen: [stepCountIs(MAX_STEPS_PER_TURN), () => conv.session.outcome !== undefined],
        abortSignal: opts.signal,
        ...(opts.providerOptions ? { providerOptions: opts.providerOptions as never } : {}),
      });
      conv.messages.push(...result.response.messages);

      const outcome = conv.session.outcome as BuildSession['outcome'];
      if (outcome?.kind === 'question') {
        return { kind: 'question', questions: outcome.questions, acceptsFile: outcome.acceptsFile };
      }
      if (outcome?.kind === 'built') {
        conv.current = { appId: outcome.appId, document: outcome.document };
        progress.stage('done');
        return { kind: 'built', appId: outcome.appId, name: outcome.name, description: outcome.description };
      }
      if (outcome?.kind === 'gave_up') {
        return {
          kind: 'failed',
          reason: outcome.reason,
          summary: 'I could not build this application. I saved my draft so nothing is lost.',
          draft: outcome.draft,
          errors: outcome.errors,
        };
      }
      // The turn ended without a tool deciding it: remind once, then give up honestly.
      if (attempt === 0) conv.messages.push({ role: 'user', content: NUDGE });
    }
    return {
      kind: 'failed',
      reason: 'silent',
      summary: 'I could not finish building this application.',
      draft: conv.session.lastDraft,
    };
  } catch (e) {
    return {
      kind: 'failed',
      reason: 'error',
      summary: 'Something went wrong while building. Please try again in a moment.',
      draft: conv.session.lastDraft,
      errors: [{ message: e instanceof Error ? e.message : String(e) }],
    };
  } finally {
    progress.stop();
  }
}
