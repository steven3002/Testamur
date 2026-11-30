import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline";

/**
 * Reads a mnemonic from the terminal without echoing it. The words stay in
 * memory for the caller and are never written anywhere.
 */
export function readMnemonic(question = "Mnemonic (hidden): "): Promise<string> {
  if (!stdin.isTTY) {
    return readPiped();
  }
  return new Promise((resolve, reject) => {
    const rl = createInterface({ input: stdin, output: stdout, terminal: true });
    const output = rl as unknown as { _writeToOutput: (s: string) => void };
    let prompted = false;
    output._writeToOutput = (s: string) => {
      if (!prompted) {
        stdout.write(s);
        prompted = true;
      }
    };
    rl.question(question, (answer) => {
      rl.close();
      stdout.write("\n");
      const words = normalise(answer);
      words ? resolve(words) : reject(new Error("No mnemonic was entered."));
    });
  });
}

async function readPiped(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stdin) chunks.push(chunk as Buffer);
  const words = normalise(Buffer.concat(chunks).toString("utf8"));
  if (!words) throw new Error("No mnemonic was given on standard input.");
  return words;
}

function normalise(input: string): string {
  return input.trim().split(/\s+/).join(" ");
}
