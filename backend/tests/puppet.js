const isMemory = ({ system }) => system.startsWith('You keep the memory');

/** A model whose words the test hands out one at a time. */
export function createPuppet() {
  const requests = [];
  let queue = [];
  let wake = () => {};
  return {
    requests,
    questions: () => requests.filter((request) => !isMemory(request)),
    summaries: () => requests.filter(isMemory),
    play(...parts) {
      queue.push(...parts);
      wake();
    },
    finish(text = 'Done') {
      this.play(text, { usage: { input: 5, output: 5 }, isCut: false });
    },
    model: {
      async *stream(request) {
        requests.push(request);
        if (isMemory(request)) {
          yield { text: 'Priya likes trains.' };
          yield { usage: { input: 5, output: 5 }, isCut: false };
          return;
        }
        queue = [];
        for (;;) {
          while (queue.length === 0) await new Promise((resolve) => (wake = resolve));
          const part = queue.shift();
          if (part instanceof Error) throw part;
          yield typeof part === 'string' ? { text: part } : part;
          if (part.usage) return;
        }
      },
    },
  };
}
