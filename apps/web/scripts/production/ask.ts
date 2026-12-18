/**
 * Asking the owner for a value in the terminal (setup and make-su). A
 * secret is read without echo, so it never shows on screen or in the
 * shell's history.
 */
import { createInterface } from "node:readline";

export function ask(question: string, hidden = false): Promise<string> {
  return new Promise((resolve) => {
    const rl = createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });
    if (hidden) {
      // Print the question, then swallow what is typed.
      const write = (
        rl as unknown as { _writeToOutput: (s: string) => void }
      )._writeToOutput.bind(rl);
      let asked = false;
      (
        rl as unknown as { _writeToOutput: (s: string) => void }
      )._writeToOutput = (s: string) => {
        if (!asked) {
          asked = true;
          write(s);
        }
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      if (hidden) process.stdout.write("\n");
      resolve(answer.trim());
    });
  });
}

/** From the environment if set, else asked; never empty. */
export async function value(name: string, hint: string, hidden: boolean) {
  const set = process.env[name]?.trim();
  if (set) return set;
  for (;;) {
    const answer = await ask(`${name} (${hint}): `, hidden);
    if (answer) return answer;
    console.log(`${name} is needed.`);
  }
}
