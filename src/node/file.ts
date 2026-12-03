import { FileBase } from './file-base.ts';
import { FileCsv, type FileCsvOptions } from './file-csv.ts';
import { FileImage } from './file-image.ts';
import { FileJson } from './file-json.ts';
import { FileNdjson } from './file-ndjson.ts';
import { FileVideo } from './file-video.ts';

/**
 * Represents a file on the file system. If the file doesn't exist, it is created the first time it is written to.
 */
export class File extends FileBase {
  /**
   * @returns FileJson adaptor for current File, adds '.json' extension if not present.
   * @example
   * const file = new File('./data').json<{ key: string }>().write({ key: 'val' }); // FileJson<{ key: string; }>
   * console.log(file.path) // '/path/to/cwd/data.json'
   * file.write({ something: 'else' }) // ❌ property 'something' doesn't exist on type { key: string; }
   * @example
   * const file = new File('./data').json<object>(); // FileJson<object>
   * file.write({ something: 'else' }) // ✅ data is typed as object
   */
  json = <T>() => new FileJson<T>(this.path);

  static get json() {
    return FileJson;
  }

  /**
   * @returns FileNdjson adaptor for current File, adds '.ndjson' extension if not present.
   */
  ndjson = <T extends object>() => new FileNdjson<T>(this.path);

  static get ndjson() {
    return FileNdjson;
  }

  /**
   * @returns FileCsv adaptor for current File, adds '.csv' extension if not present.
   * @example
   * const file = await new File('a').csv<{ col: string }>(); // FileCsv<{ col: string; }>
   * await file.write([ { col2: 'val2' } ]); // ❌ 'col2' doesn't exist on type { col: string; }
   * await file.write([{ col: 'val' }]); // ✅ Writes one row
   * await file.write([{ col: 'val2' }, { col: 'val3' }]); // ✅ Writes multiple rows
   */
  csv = async <T extends object>(options?: FileCsvOptions<T>) => new FileCsv<T>(this.path, options);

  static get csv(): typeof FileCsv {
    return FileCsv;
  }

  image = async () => new FileImage(this.path);

  static get image() {
    return FileImage;
  }

  video = async () => new FileVideo(this.path);

  static get video() {
    return FileVideo;
  }
}
