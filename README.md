# Kit

Basic tools for quick projects

# Installing

[![NPM Version](https://img.shields.io/npm/v/%40brianbuie%2Fkit)](https://www.npmjs.com/package/@brianbuie/kit)

```
npm add @brianbuie/kit
```

```ts
import { Fetcher } from '@brianbuie/kit';
```

If you run into issues with node.js modules being bundled for the browser, you can import from `@brianbuie/kit/core` or import modules individually:

```ts
import { Cache } from '@brianbuie/kit/cache';
import { Cmd } from '@brianbuie/kit/cmd';
```

The `TypeWriter` module is separate from the main export and needs `quicktype-core` installed as a peer dependency.

```ts
import { TypeWriter } from '@brianbuie/kit/type-writer';
```

## Extending Config

### tsconfig.json

```json
{
  "extends": "./node_modules/@brianbuie/kit/tsconfig.json"
}
```

### prettier.config.js

```js
export * from './node_modules/@brianbuie/kit/prettier.config.js';
```

# Changelog

## 5.1.0

- `File.ensureExists` renamed to `File.assertExists`
- `FileJson.write` and `File.writeText` now accept a fallback parameter to return when the file doesn't exist.
- Removed `SshAgent` and added `ssh` option for any command.
- New `SshAdapter` for persistent SSH config without defining which commands it will be used for.

## 5.0.1

- Fix exports for `ffmpeg`, `ffprobe`, `Args`, and `SshAgent`

## 5.0.0

- Refactor `Cmd` to handle args predictably, added documentation
- `Cmd` can now be instantiated with `defaultArgs`, similar to `Fetcher` and other modules here.
- new `SshAgent` class for using `Cmd` methods over ssh.

## 4.0.1

- Fix `File` methods `csv`, `video`, and `image` to not be async anymore.

## 4.0.0

- File constructors no longer accept input and don't write to file in the constructor.
- File write methods now return `this` instead of `void`, so they can be chained immediately after construction and still return the instance afterwards
- `Dir.images`, `Dir.videos` return `File[]` instead of `FileVideo[]` and `FileImage[]`, to help prevent type gymnastics.

## 3.10.5

- `LOG_FORMAT=PRETTY` env variable to force pretty logging, because `NODE_ENV=production` changes format to json.

## 3.10.4

- Un-deprecate `Cmd.run`, will keep it as an alias for `Cmd.capture`.

## 3.10.3

- Rename `Cmd.run` -> `Cmd.capture`. `run` still works, but is marked as deprecated.
- `Cmd.promptSecret` -> `Cmd.secret`

## 3.10.2

- Add `Cmd.promptSecret` to prompt for a secret value. echo is temporarily disabled at TTY level, so it triggers iTerm2 password manager.

## 3.10.1

- Optimize imports from `lodash`

## 3.10.0

- Renamed `throwIfMissing` to `ensureExists` on both `File` and `Dir` classes.

## 3.9.2

- New `File.throwIfMissing()` and `Dir.throwIfMissing()` methods to throw an error when a file or directory doesn't exist. It returns `this`, so it can be chained with other methods.
- Updated comments on all `Dir` methods to clarify which ones will create the directory on the filesystem when it doesn't exist.

## 3.9.1

- new `JsonDb` module for a quick and dirty database in a json file

## 3.9.0

- The node.js file-based `Cache` is now `JsonCache`, the browser-safe `Cache` is unchanged.

## 3.8.0

- Remove domain from `Fetcher`'s `buildUrl` method (remove dependency on `extract-domain` package)
- `buildUrl` method now returns `URL` instead of `[URL, string]`, which will break in places that call the method directly. This should get caught when typechecking though.
- `fetchText`, `fetchJson` methods shouldn't be affected.

## 3.7.2

- Update `date-fns` imports to only specific modules.

## 3.7.1

- Added individual module exports to speed up imports when not using a bundler or build step. `import { Fetcher } from "@brianbuie/kit/fetcher"`

## 3.7.0

- New `Cmd.pipe` method for interactive commands.
- Removed `Cmd.bin` config

## 3.6.1

- Export types for `FileCsv`, `FileImage`, `FileJson`, `FileNdjson`, `FileVideo`

## 3.6.0

- `Dir.videos` and `Dir.images` return instances of `FileVideo` and `FileImage`, instead of the generic `File`.
- `Dir.clear` falls back to `fs.rmdir` when `trash` fails (e.g. smb volume on MacOS)

## 3.5.0

- Added `{ date: true }` option on `Dir` to prefix all files with the date
- `Env.throwIfWin32`
- locked down `Dir.clear`, to prevent accidents. Now uses `trash`, so mistakes are recoverable.

## 3.4.0

- Remove confusing `Fetcher.buildHeaders` override function. Just extend the class for method overrides.

## 3.3.2

- New `Log.timer` method.

## 3.3.1

- `Log` handles browser vs node.js internally, instead of relying on separate exports

## 3.3.0

- `Fetcher`
  - new `buildHeaders` option for providing a function that's called on every request. Hopefully prevents needing to "break glass" and extend the base `Fetcher` class.
  - 2 arguments can be provided when creating an instance, first arg can be a string for the URL base.
- `File` - Individual file types (eg. FileJson, FileCsv) are not exported anymore, they're only accessible via `fileInstance.json()` or `new File.json()`.
- `Cache` - Added argument for Storage, simplifying inheritance.

## 3.2.0

- `TypeWriter` just takes an output path as the first parameter, instead of trying to name the file based on the module name input.
- `File.copyTo` and `File.moveTo` look for a second parameter to use as the new filename. Current filename is used by default
- new `parsePath` function that's a little better than `path.parse()`, but still sucks, just in a different way.

## 3.1.1

- `File.trash()` to move the file to system's trash, instead of deleting.
- new `File.moveTo` and `File.copyTo` methods

## 3.1.0

- Changed my mind about `Env.var`, switched to `Env.get` (might be defined) and `Env.need` (throws when undefined)

## 3.0.1

- `Env.var` can be called with a second argument for `required`, to throw when not found.

## 3.0.0

- Platform neutral export renamed to `@brianbuie/kit/core`
- `Cache` option for save location is now `dir` (was `path`).
  - Breaking: Defaults to in-memory store if `dir` is not provided
  - Can be used in the browser now (uses local storage)
- `Log` can be used in browser

## 2.0.7

- Fix incorrect export for `@brianbuie/kit/neutral`

## 2.0.5

- Node and platform neutral pieces are exported separately now
  - All should be importable from `@brianbuie/kit` in node
  - If needed, import platform neutral parts (`Fetcher`, `Format`, `snapshot`, `timeout`) from `@brianbuie/kit/neutral`

## 2.0.3

- Changed name from `@brianbuie/node-kit` to just `@brianbuie/kit`

## 2.0.0

- `Log` reverted to previous custom implementation, no more pino
  - `Log.alert` (was `Log.fatal`)
  - Fixed log levels for Google Cloud
  - New `isGcloud` and `isProd` properties (defaults from `process.env`)
- `Fetcher` added new options to override transport and delay methods
- `Cache` uses config object instead of multiple args. Added options for `path`.
- `TypeWriter` is now a separate export
  - `quicktype-core` needs to be installed as a dependency in projects that use it
  - Needs to be imported from "@brianbuie/kit/TypeWriter"
- `File` refactored to `FileBase` that's inherited by all file types
  - If projects relied on `instanceof File`, that won't work anymore.

## 1.0.0

- `File` Breaking changes,
  - Removed intermediate `FileType` class, all types now inherit from `File`
  - Base `File` class
    - `read()` → `readText()`
    - `write()` → `writeText()` and doesn't handle writing from stream anymore
    - `writeStream()` is a method now and writes from readable stream
    - `get writeStream` → `get writable`
    - `get readStream` → `get readable`
    - `lines()` → `readTextLines()`
    - `append()` → `appendTextLines()`
  - None of the file types can be constructed with initial data anymore, since some of the writes are async and some file types have additional options, which is confusing.
    - The `File.json`, `File.csv`, etc. methods do still allow initial data, since that creation method can be async
  - The other methods on specific file types should be the same as before.
- All class methods now use arrow functions, to prevent binding issues.
- `Cmd.ffmpeg` and `Cmd.ffprobe` look for `process.env.FFMPEG_PATH` and `process.env.FFPROBE_PATH` locations

## 0.16.1

- New `Cmd` utility for running shell commands, handling output and errors
  - `Cmd.ffmpeg` and `Cmd.ffprobe` added with basic config for handling output (ffmpeg and ffprobe need to be installed separately)
- New `FileTypeImage` and `FileTypeVideo` extensions with methods to get media dimensions

## 0.16.0

- `Log` rewritten using [pino](https://github.com/pinojs/pino) under the hood. Will require updates in projects:
  - `message` is still first argument, but second argument should include all details, instead of using an arbitrary number of args
  - Errors should use the `err` key in the details object, instead of passing the error as an argument
  - Dev defaults to `debug` level, prod defaults to `info`, use `LOG_LEVEL=info` env variable
  - Removed `alert` and `notice` levels
  - New `fatal` level above `error`
  - New `trace` level, below `debug`
- `Dir.txtFiles` renamed from `Dir.textFiles`, for consistency with other file types
- `JsonFileType` & `NdJsonFileType` no longer user the `snapshot` hack to stringify special objects. Will remove `snapshot` in the future.
- `FileTypeCsv`
  - Second argument changed from `keys` array to options object (`keys` can be provided as option)
  - Automatic parsing of numbers, booleans, and nulls can be disabled (`parseNumbers`, `parseBooleans`, `parseNulls`)
- Removed `@types/node` as peer dependency
- Added explicit return types for everything

## 0.15.1

- `Dir` uses YYYYMMDD as default name
- `File` uses YYYYMMDD-HHmmss as default name

## 0.15.0

- `TypeWriter` option for `outFile`, defaults to `[moduleName].types.ts`

# Development

Typecheck and run all tests from `*.test.ts` files

```
pnpm test
```

Format with Prettier, generate API docs for this Readme

```
pnpm run build
```

Release a new version

- runs test and build
- If no unstaged changes, creates a new commit with version tag (`preversion` script in package.json)
- Pushes to github (`postversion` script in package.json)
- Triggers github workflow that publishes to npm

```
pnpm version [patch|minor|major]
```
