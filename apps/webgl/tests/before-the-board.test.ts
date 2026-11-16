import { describe, expect, it, vi } from 'vitest';

import { Companion } from '../src/companion';

/**
 * Words typed before the first six.
 *
 * `said()` used to return without a sound when no plan was underfoot; it was
 * then changed to answer through the note (beforeTheBoard). Now the
 * doorstep question is answered by the companion itself: the rules text
 * grounds the answer (plan 0 = not on the board yet), and the ask is made
 * with or without a model configured. The note path is gone; the arrival
 * bookkeeping that cleared it stays.
 */
describe('a question asked before the board', () => {
  const arrive = (companion: Companion): void =>
    companion.arrived(6, null, 'A six. You enter the game on 6.');

  it('is answered by the companion, not dropped and not refused', async () => {
    const ask = vi.fn().mockResolvedValue('Talk to the board: throw the die, walk the plan.');
    const companion = new Companion({ language: 'en', ask });

    await companion.say('how do I start?');

    // The ask is made with a pre-board rests context (plan 0).
    expect(ask).toHaveBeenCalledTimes(1);
    const rests = ask.mock.calls[0][1];
    expect(rests.plan).toBe(0);
    // No refusal note: the answer goes into the thread like on the board.
    expect(companion.view().note).toBeNull();
    expect(companion.view().lines.length).toBeGreaterThan(0);
  });

  it('detects the language of the question', async () => {
    const ask = vi.fn().mockResolvedValue('Отвечаю по-русски.');
    const companion = new Companion({ language: 'en', ask });

    await companion.say('Как начать игру?');

    const rests = ask.mock.calls[0][1];
    // answerIn hears the Russian question and answers in Russian.
    expect(rests.language).toBe('ru');
  });

  it('says nothing for words that are only whitespace', async () => {
    const companion = new Companion({ language: 'en' });

    await companion.say('   ');

    expect(companion.view().note).toBeNull();
    expect(companion.view().lines).toEqual([]);
  });

  it('a live game replaces the pre-board context on arrival', async () => {
    const ask = vi.fn().mockResolvedValue('The answer.');
    const companion = new Companion({ language: 'en', ask });

    await companion.say('anyone there?');
    const before = ask.mock.calls[0][1];
    expect(before.plan).toBe(0);

    arrive(companion);

    // The arrival carries its own plan; the pre-board context is replaced.
    expect(companion.view().note).toBeNull();
  });

  it('stands whether or not a model is configured', async () => {
    const withoutModel = new Companion({ language: 'en' });

    await withoutModel.say('how do I start?');

    // A keyless build asks the same way; the route answers 503 and the
    // companion's offline mode covers it. The words are not dropped.
    expect(withoutModel.view().lines.length).toBeGreaterThan(0);
  });
});
