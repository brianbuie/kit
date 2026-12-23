import { spawn, execFileSync, type SpawnOptionsWithoutStdio } from 'child_process';
import { createInterface } from 'readline/promises';
import { parseArgsStringToArgv as parseArgs } from 'string-argv';
import merge from 'lodash-es/merge.js';
import flattenDeep from 'lodash-es/flattenDeep.js';

export type CmdArgs = string | (string | number | null | undefined | CmdArgs)[];

export class Args {
  static toString = (args: CmdArgs) =>
    typeof args === 'string'
      ? args
      : flattenDeep(args)
          .filter(a => a !== undefined)
          .join(' ');

  static toArray = (args: CmdArgs) => parseArgs(this.toString(args));
}

const pipe = async (cmd: string, args: string[], opts?: SpawnOptionsWithoutStdio): Promise<void> => {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { ...opts, stdio: 'inherit' });
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (signal) return reject(new Error(`${cmd} terminated by ${signal}`));
      if (code) return reject(new Error(`${cmd} exited with code ${code}`));
      resolve();
    });
  });
};

const capture = async (cmd: string, args: string[], opts?: SpawnOptionsWithoutStdio): Promise<string> => {
  const options = merge({ timeout: 5 * 60 * 1000 }, opts);
  return new Promise((resolve, reject) => {
    let stdout = '';
    let stderr = '';
    const child = spawn(cmd, args, options);
    child.stdout.on('data', chunk => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', chunk => {
      stderr += chunk.toString();
    });
    child.on('close', () => {
      const err = stderr.trim();
      if (err.length) return reject(new Error(stderr));
      resolve(stdout.trim());
    });
  });
};

const secret = async (prompt: string) => {
  const stty = (...args: string[]): string =>
    execFileSync('stty', args, {
      stdio: ['inherit', 'pipe', 'inherit'],
      encoding: 'utf8',
    }).trim();
  const original = stty('-g');
  const rl = createInterface({
    input: process.stdin,
    terminal: false,
  });
  const controller = new AbortController();
  const onInterrupt = () => controller.abort();
  process.once('SIGINT', onInterrupt);
  try {
    stty('-echo');
    process.stdout.write(prompt);
    return await rl.question('', {
      signal: controller.signal,
    });
  } finally {
    stty(original);
    rl.close();
    process.removeListener('SIGINT', onInterrupt);
    process.stdout.write('\n');
  }
};

/**
 * Run commands with arguments supplied as a string or an array.
 *
 * Static methods:
 * - `Cmd.pipe` pass IO to current process's console
 * - `Cmd.capture` & `Cmd.run` run as a child process, returning stdout as a string after completion
 * - `Cmd.secret` Block current process and wait for secret/password input.
 *
 * Create a new instance for specific commands. Same static methods as above, but with default arguments/options
 *
 * @example
 * const ffmpeg = new Cmd('ffmpeg', '-y -loglevel error');
 * await ffmpeg('-i "video.mp4" -c copy "out.mp4"');
 * // = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'video.mp4', '-c', 'copy' 'out.mp4']);
 */
export class Cmd {
  /**
   * Spawn a child process attached to the current process's stdin/stdout/stderr, for interactive commands.
   * @returns Promise that rejects on non-zero exit code.
   */
  static pipe = async (cmd: string, args: CmdArgs, opts?: SpawnOptionsWithoutStdio): Promise<void> =>
    pipe(cmd, Args.toArray(args), opts);

  /**
   * Capture trimmed stdout from a child process. Rejects if stderr contains non-whitespace text,
   * regardless of exit code. The default timeout is five minutes.
   */
  static capture = async (cmd: string, args: CmdArgs, opts?: SpawnOptionsWithoutStdio): Promise<string> =>
    capture(cmd, Args.toArray(args), opts);

  /** alias for `Cmd.capture` */
  static run = Cmd.capture;

  /**
   * Prompt for a secret value, like password. Temporarily disables echo at the TTY level, to trigger password manager in iTerm2.
   * SIGINT (Ctrl+C) will exit prompt without exiting process. Be sure to handle empty output.
   */
  static secret = (prompt: string) => secret(prompt);

  cmd;
  defaultArgs;
  defaultOpts;

  constructor(cmd: string, defaultArgs: CmdArgs = [], defaultOpts: SpawnOptionsWithoutStdio = {}) {
    this.cmd = cmd;
    this.defaultArgs = defaultArgs;
    this.defaultOpts = defaultOpts;
  }

  pipe = (args: CmdArgs, opts: SpawnOptionsWithoutStdio = {}) =>
    pipe(this.cmd, Args.toArray([this.defaultArgs, args]), { ...this.defaultOpts, ...opts });

  capture = (args: CmdArgs, opts: SpawnOptionsWithoutStdio = {}) =>
    capture(this.cmd, Args.toArray([this.defaultArgs, args]), { ...this.defaultOpts, ...opts });

  run = this.capture;
}

/**
 * ffmpeg configured to only log errors. ffmpeg needs to exist in $PATH
 *
 * @example
 * await ffmpeg('-i "video.mp4" -c copy "out.mp4"');
 * // = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'video.mp4', '-c', 'copy' 'out.mp4']);
 */
export const ffmpeg = new Cmd('ffmpeg', '-y -loglevel error', { timeout: 10 * 60 * 1000 });

/**
 * ffprobe configured to only print specified data and critical errors
 *
 * @example
 * await ffprobe(`-select_streams v:0 -show_entries stream -of json "${video.path}"`)
 * // = spawn('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream', '-of', 'json', '"/path/to/video.mp4"'])
 * // (prints stream info in json format)
 */
export const ffprobe = new Cmd('ffprobe', '-v error', { timeout: 10 * 60 * 1000 });

/**
 * An SSH connection for running commands
 *
 * @example
 * const nas = new SshAgent('-F ~/.ssh/config user@nas.example.com');
 * await nas.pipe('docker logs -f --tail 200 example-container');
 * // = spawn('ssh', ['-F', '~/.ssh/config', 'user@nas.example.com', 'docker logs -f --tail 200 example-container']);
 * // The remote command is passed as one argument, preserving its quotes.
 */
export class SshAgent {
  sshOptions;

  constructor(sshOptions: CmdArgs) {
    this.sshOptions = sshOptions;
  }

  args = (args: CmdArgs) => [...Args.toArray(this.sshOptions), Args.toString(args)];

  pipe = (args: CmdArgs) => pipe('ssh', this.args(args));

  capture = (args: CmdArgs) => capture('ssh', this.args(args));

  run = this.capture;
}
