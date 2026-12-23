import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';

const mocks = vi.hoisted(() => ({
  execFileSync: vi.fn(),
  spawn: vi.fn(),
  createInterface: vi.fn(),
  question: vi.fn(),
  close: vi.fn(),
}));

vi.mock('child_process', () => ({
  execFileSync: mocks.execFileSync,
  spawn: mocks.spawn,
}));

vi.mock('readline/promises', () => ({
  createInterface: mocks.createInterface,
}));

import { Cmd, SshAdapter } from './cmd.ts';

describe('Cmd arguments', () => {
  it('flattens nested arguments and parses quoted values into argv entries', () => {
    const args = ['--input', '"video file.mp4"', ['-c', 'copy'], undefined, 42];

    expect(Cmd.argsString(args)).toBe('--input "video file.mp4" -c copy 42');
    expect(Cmd.argsArray(args)).toEqual(['--input', 'video file.mp4', '-c', 'copy', '42']);
  });
});

describe('SshAdapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('passes SSH options and the complete remote command as argv entries', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const adapter = new SshAdapter('-F ~/.ssh/config user@nas.example.com');

    const result = adapter.pipe('docker', 'logs -f --tail 200 example-container');

    expect(mocks.spawn).toHaveBeenCalledWith(
      'ssh',
      ['-F', '~/.ssh/config', 'user@nas.example.com', 'docker logs -f --tail 200 example-container'],
      { stdio: 'inherit' },
    );
    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it('preserves quotes in the remote command when capturing output', async () => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
    });
    mocks.spawn.mockReturnValue(child);
    const adapter = new SshAdapter('-F ~/.ssh/config user@nas.example.com');

    const result = adapter.capture('grep', '"foo bar" file.txt');

    expect(mocks.spawn).toHaveBeenCalledWith(
      'ssh',
      ['-F', '~/.ssh/config', 'user@nas.example.com', 'grep "foo bar" file.txt'],
      { timeout: 300000 },
    );
    child.stdout.emit('data', Buffer.from('match\n'));
    child.emit('close', 0, null);
    await expect(result).resolves.toBe('match');
  });

  it('combines SSH arguments without passing them as spawn options', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const adapter = new SshAdapter(['-F', '"ssh config"']);

    const result = adapter.pipe('docker', ['logs', 'container'], { ssh: ['-p', 2222, 'user@host'], cwd: '/example' });

    expect(mocks.spawn).toHaveBeenCalledWith(
      'ssh',
      ['-F', 'ssh config', '-p', '2222', 'user@host', 'docker logs container'],
      { cwd: '/example', stdio: 'inherit' },
    );
    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it.each(['capture', 'run'] as const)('%s uses the adapter SSH options', async method => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
    });
    mocks.spawn.mockReturnValue(child);
    const adapter = new SshAdapter('user@host');

    const result = adapter[method]('echo', '"hello world"', { timeout: 1234 });

    expect(mocks.spawn).toHaveBeenCalledWith('ssh', ['user@host', 'echo "hello world"'], { timeout: 1234 });
    child.stdout.emit('data', Buffer.from('hello world\n'));
    child.emit('close', 0, null);
    await expect(result).resolves.toBe('hello world');
  });

  it('creates a command with combined SSH options and default arguments', async () => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
    });
    mocks.spawn.mockReturnValue(child);
    const adapter = new SshAdapter(['-F', '"ssh config"']);
    const command = adapter.cmd('grep', ['-n', '"foo bar"'], { ssh: '-p 2222 user@host', cwd: '/default' });

    const result = command.run('"file name.txt"', { cwd: '/override' });

    expect(mocks.spawn).toHaveBeenCalledWith(
      'ssh',
      ['-F', 'ssh config', '-p', '2222', 'user@host', 'grep -n "foo bar" "file name.txt"'],
      { timeout: 300000, cwd: '/override' },
    );
    child.stdout.emit('data', 'match\n');
    child.emit('close', 0, null);
    await expect(result).resolves.toBe('match');
  });
});

describe('Cmd command execution', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['capture', 'run'] as const)(
    '%s captures stdout with the existing options and error behavior',
    async method => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
      });
      mocks.spawn.mockReturnValue(child);
      const result = Cmd[method]('git', ['--version'], { cwd: '/example' });
      expect(mocks.spawn).toHaveBeenCalledWith('git', ['--version'], { cwd: '/example', timeout: 300000 });
      child.stdout.emit('data', Buffer.from(' version \n'));
      child.emit('close', 1, null);
      await expect(result).resolves.toBe('version');

      const failedChild = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
      });
      mocks.spawn.mockReturnValue(failedChild);
      const failure = Cmd[method]('git', []);
      failedChild.stderr.emit('data', Buffer.from('warning\n'));
      failedChild.emit('close', 0, null);
      await expect(failure).rejects.toThrow('warning');
    },
  );

  it('captures multiple output chunks while ignoring whitespace-only stderr', async () => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
    });
    mocks.spawn.mockReturnValue(child);
    const result = Cmd.capture('echo', []);

    child.stdout.emit('data', ' first');
    child.stdout.emit('data', Buffer.from(' second\n'));
    child.stderr.emit('data', ' \n');
    child.emit('close', 0, null);
    await expect(result).resolves.toBe('first second');
  });

  it.each(['capture', 'run'] as const)('%s sends the complete command over SSH', async method => {
    const child = Object.assign(new EventEmitter(), {
      stdout: new EventEmitter(),
      stderr: new EventEmitter(),
    });
    mocks.spawn.mockReturnValue(child);
    const result = Cmd[method]('grep', ['"foo bar"', 'file.txt'], {
      ssh: ['-p', 2222, 'user@host'],
      cwd: '/example',
    });

    expect(mocks.spawn).toHaveBeenCalledWith('ssh', ['-p', '2222', 'user@host', 'grep "foo bar" file.txt'], {
      cwd: '/example',
      timeout: 300000,
    });
    child.stdout.emit('data', 'match\n');
    child.emit('close', 0, null);
    await expect(result).resolves.toBe('match');
  });

  it('passes the complete command to SSH when piping', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const result = Cmd.pipe('docker', ['logs', '-f', 'container'], { ssh: 'user@host', cwd: '/example' });

    expect(mocks.spawn).toHaveBeenCalledWith('ssh', ['user@host', 'docker logs -f container'], {
      cwd: '/example',
      stdio: 'inherit',
    });
    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it.each(['capture', 'run'] as const)(
    'instance %s combines arguments once and lets per-call options override defaults',
    async method => {
      const child = Object.assign(new EventEmitter(), {
        stdout: new EventEmitter(),
        stderr: new EventEmitter(),
      });
      mocks.spawn.mockReturnValue(child);
      const command = new Cmd('grep', ['-n', '"foo bar"'], { cwd: '/default', timeout: 1000 });

      const result = command[method]('"file name.txt"', { cwd: '/override' });

      expect(mocks.spawn).toHaveBeenCalledWith('grep', ['-n', 'foo bar', 'file name.txt'], {
        cwd: '/override',
        timeout: 1000,
      });
      child.stdout.emit('data', 'match\n');
      child.emit('close', 0, null);
      await expect(result).resolves.toBe('match');
    },
  );

  it('instance pipe combines defaults with per-call arguments and options', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const command = new Cmd('git', ['-C', '"/default path"'], { cwd: '/default' });

    const result = command.pipe(['add', '"file name.txt"'], { cwd: '/override' });

    expect(mocks.spawn).toHaveBeenCalledWith('git', ['-C', '/default path', 'add', 'file name.txt'], {
      cwd: '/override',
      stdio: 'inherit',
    });
    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it('instance options can override the default SSH destination', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const command = new Cmd('docker', 'logs', { ssh: 'original@host' });

    const result = command.pipe('container', { ssh: 'other@host' });

    expect(mocks.spawn).toHaveBeenCalledWith('ssh', ['other@host', 'docker logs container'], { stdio: 'inherit' });
    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it('passes quoted instance arguments intact to a real child process', async () => {
    const actual = await vi.importActual<typeof import('child_process')>('child_process');
    mocks.spawn.mockImplementationOnce(actual.spawn);
    const command = new Cmd(process.execPath, ['-e', 'process.stdout.write(JSON.stringify(process.argv.slice(1)))']);

    await expect(command.capture('"hello world"')).resolves.toBe('["hello world"]');
  });

  it('pipe inherits stdio and resolves when the command exits successfully', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const result = Cmd.pipe('git', ['add', '-p'], { cwd: '/example' });
    expect(mocks.spawn).toHaveBeenCalledWith('git', ['add', '-p'], { cwd: '/example', stdio: 'inherit' });
    child.emit('close', 0, null);
    await expect(result).resolves.toBeUndefined();
  });

  it('pipe rejects when the command exits with a nonzero code', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const result = Cmd.pipe('git', []);
    child.emit('close', 2, null);
    await expect(result).rejects.toThrow('git exited with code 2');
  });

  it('pipe rejects when the process is terminated by a signal', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const result = Cmd.pipe('git', []);
    child.emit('close', null, 'SIGTERM');
    await expect(result).rejects.toThrow('git terminated by SIGTERM');
  });

  it('pipe rejects when spawning fails', async () => {
    const child = new EventEmitter();
    mocks.spawn.mockReturnValue(child);
    const result = Cmd.pipe('missing-command', []);
    child.emit('error', new Error('spawn failed'));
    await expect(result).rejects.toThrow('spawn failed');
  });
});

describe('Cmd.secret', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.execFileSync.mockReturnValue('');
    mocks.execFileSync.mockReturnValueOnce('original-state');
    mocks.createInterface.mockReturnValue({
      question: mocks.question,
      close: mocks.close,
    });
  });

  it('disables terminal echo while prompting and restores the original terminal state', async () => {
    mocks.question.mockResolvedValue('secret');
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);

    await expect(Cmd.secret('Password: ')).resolves.toBe('secret');

    expect(mocks.execFileSync.mock.calls.map(([, args]) => args)).toEqual([['-g'], ['-echo'], ['original-state']]);
    expect(mocks.createInterface).toHaveBeenCalledWith({
      input: process.stdin,
      terminal: false,
    });
    expect(mocks.question).toHaveBeenCalledWith('', {
      signal: expect.any(AbortSignal),
    });
    expect(write.mock.calls.map(([text]) => text)).toEqual(['Password: ', '\n']);
    expect(mocks.close).toHaveBeenCalledOnce();
  });

  it('restores terminal state and cleans up when interrupted with SIGINT', async () => {
    mocks.question.mockImplementation(
      (_prompt: string, { signal }: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        }),
    );
    const write = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const interruptListeners = process.listenerCount('SIGINT');
    const prompt = Cmd.secret('Password: ');

    process.emit('SIGINT');

    await expect(prompt).rejects.toMatchObject({ name: 'AbortError' });

    expect(mocks.execFileSync.mock.calls.map(([, args]) => args)).toEqual([['-g'], ['-echo'], ['original-state']]);
    expect(write.mock.calls.map(([text]) => text)).toEqual(['Password: ', '\n']);
    expect(mocks.close).toHaveBeenCalledOnce();
    expect(process.listenerCount('SIGINT')).toBe(interruptListeners);
  });
});
