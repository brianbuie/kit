import { spawn, execFileSync, type SpawnOptionsWithoutStdio } from 'child_process';
import { createInterface } from 'readline/promises';
import { parseArgsStringToArgv } from 'string-argv';
import merge from 'lodash-es/merge.js';

export type CmdArgsInput = string | (string | number | null | undefined | CmdArgsInput)[];

export type CmdOptions = SpawnOptionsWithoutStdio & {
  ssh?: CmdArgsInput;
};

/**
 * Run commands with arguments supplied as a string or an array.
 *
 * Static methods:
 * - `Cmd.pipe` pass IO to current process's console
 * - `Cmd.capture` & `Cmd.run` run as a child process, returning stdout as a string after completion
 * - `Cmd.secret` Block current process and wait for secret/password input.
 *
 * Create a new instance for specific commands. Same static methods as above, but with default arguments & options
 * @example
 * const ffmpeg = new Cmd('ffmpeg', '-y -loglevel error');
 * await ffmpeg('-i "video.mp4" -c copy "out.mp4"');
 * // = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', 'video.mp4', '-c', 'copy' 'out.mp4']);
 *
 * Use the `ssh` option for SSH connections
 * @example
 * await Cmd.pipe('docker', 'logs -f --tail 200 example-container', { ssh: '-F ~/.ssh/config user@example.com' });
 * // = spawn('ssh', ['-F', '~/.ssh/config', 'user@example.com', 'docker logs -f --tail 200 example-container']);
 * const dockerLogs = new Cmd('docker', 'logs -f --tail 200', { ssh: 'user@example.com' });
 * await dockerLogs.pipe('example-container');
 * // = spawn('ssh', ['user@example.com', 'docker logs -f --tail 200 example-container']);
 */
export class Cmd {
  static argsString = (input: CmdArgsInput) =>
    [input]
      .flat(Infinity as 10)
      .filter(a => a !== undefined)
      .join(' ');

  static argsArray = (input: CmdArgsInput) => parseArgsStringToArgv(this.argsString(input));

  protected static _pipe = async (cmd: string, args: string[], opts?: SpawnOptionsWithoutStdio): Promise<void> => {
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

  /**
   * Spawn a child process attached to the current process's stdin/stdout/stderr, for interactive commands.
   * @returns Promise that rejects on non-zero exit code.
   */
  static pipe = async (cmd: string, args: CmdArgsInput, { ssh, ...opts }: CmdOptions = {}): Promise<void> =>
    ssh
      ? this._pipe('ssh', [...this.argsArray(ssh), this.argsString([cmd, args])], opts)
      : this._pipe(cmd, this.argsArray(args), opts);

  protected static _capture = async (cmd: string, args: string[], opts?: SpawnOptionsWithoutStdio): Promise<string> => {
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

  /**
   * Capture trimmed stdout from a child process. Rejects if stderr contains non-whitespace text,
   * regardless of exit code. The default timeout is five minutes.
   */
  static capture = async (cmd: string, args: CmdArgsInput, { ssh, ...opts }: CmdOptions = {}): Promise<string> =>
    ssh
      ? this._capture('ssh', [...this.argsArray(ssh), this.argsString([cmd, args])], opts)
      : this._capture(cmd, this.argsArray(args), opts);

  /** alias for `Cmd.capture` */
  static run = Cmd.capture;

  /**
   * Prompt for a secret value, like password. Temporarily disables echo at the TTY level, to trigger password manager in iTerm2.
   * SIGINT (Ctrl+C) will exit prompt without exiting process. Be sure to handle empty output.
   */
  static secret = async (prompt: string) => {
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

  cmd;
  args;
  opts;

  constructor(cmd: string, args: CmdArgsInput = [], opts: CmdOptions = {}) {
    this.cmd = cmd;
    this.args = args;
    this.opts = opts;
  }

  pipe = (args: CmdArgsInput, opts: CmdOptions = {}) =>
    Cmd.pipe(this.cmd, [this.args, args], { ...this.opts, ...opts });

  capture = (args: CmdArgsInput, opts: CmdOptions = {}) =>
    Cmd.capture(this.cmd, [this.args, args], { ...this.opts, ...opts });

  run = this.capture;
}

/**
 * Save SSH options to reuse on multiple commands.
 * You can run `Cmd` methods directly (`pipe`, `capture`, `run`) or generate `Cmd` instances with the SSH options baked in.
 */
export class SshAdapter {
  sshArgs;

  constructor(sshArgs: CmdArgsInput) {
    this.sshArgs = sshArgs;
  }

  makeOpts = (opts: CmdOptions = {}) => ({ ...opts, ssh: Cmd.argsString([this.sshArgs, opts.ssh]) });

  cmd = (cmd: string, args: CmdArgsInput, opts: CmdOptions = {}) => new Cmd(cmd, args, this.makeOpts(opts));

  pipe = (cmd: string, args: CmdArgsInput, opts: CmdOptions = {}) => Cmd.pipe(cmd, args, this.makeOpts(opts));

  capture = (cmd: string, args: CmdArgsInput, opts: CmdOptions = {}) => Cmd.capture(cmd, args, this.makeOpts(opts));

  run = this.capture;
}

/**
 * ffmpeg configured to only log errors. ffmpeg needs to exist in $PATH
 *
 * @example
 * await ffmpeg('-i "/path to/video.mp4" -c copy "out.mp4"');
 * // = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', '/path to/video.mp4', '-c', 'copy' 'out.mp4']);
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
