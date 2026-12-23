import { FileBase } from './file-base.ts';

/**
 * A .json file that maintains data type when reading/writing.
 * > ⚠️ This is mildly unsafe, json files should be validated at runtime!
 * @example
 * const file = new FileJson<{ key: string }>('./data').write({ key: 'val' }); // FileJson<{ key: string; }>
 * console.log(file.path) // '/path/to/cwd/data.json'
 * file.write({ something: 'else' }) // ❌ property 'something' doesn't exist on type { key: string; }
 * @example
 * const file = new FileJson<object>('./data'); // FileJson<object>
 * file.write({ something: 'else' }) // ✅ data is typed as object
 * @example
 * const file = new FileJson<number>('./number.json'); // FileJson<number>
 * console.log(file.read(42)); // Fallback value when the file doesn't exist
 * // 42
 */
export class FileJson<T> extends FileBase {
  constructor(filepath: string) {
    super(filepath.endsWith('.json') ? filepath : filepath + '.json');
    this.read = this.read.bind(this);
  }

  /**
   * @param fallback Value to return when the file doesn't exist.
   */
  read(): T | undefined;
  read(fallback: T): T;
  read(fallback?: T): T | undefined {
    return this.exists ? (JSON.parse(this.readText()!) as T) : fallback;
  }

  write = (contents: T): this => {
    this.writeText(JSON.stringify(contents, null, 2));
    return this;
  };
}
