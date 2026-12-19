// Command-line front end for stage0 (RFC 0011 subtasks 3 and 4). It reads no files and starts no
// processes; it writes only to the two writers it is given, so tests can pass fakes.
//
// ponytail: this module reads no file, so check, run and build on a source file reach its
// "no front end yet" branch only when main.ts does not read the file: the file is missing, or it is a
// `run` of a program the skeleton does not compile. main.ts answers every other source file (RFC 0109
// subtask 20). Ceiling: that message is not a diagnostic. Upgrade path: a record for a missing file,
// in the RFC that defines one.
import { toJsonLine, type Diagnostic } from './diagnostic.ts';
import { CATALOGUE } from './catalogue-data.ts';
import { explainLine } from './explain.ts';
import { isSourceFile } from './source-file.ts';

export interface Writer {
  write(text: string): unknown;
}

export interface Io {
  stdout: Writer;
  stderr: Writer;
}

const VERSION = 'glyphc 0.0.0';
const USAGE = 'usage: glyphc --version | check [--module] FILE | run FILE | build FILE -o OUT';

// Returns the exit status: 0 for --version and for explain with a known code, 1 for a path that is
// not a source file and for explain with an unknown code, 2 for everything else in this subtask.
export function run(argv: readonly string[], io: Io): number {
  if (argv.length === 1 && argv[0] === '--version') {
    io.stdout.write(`${VERSION}\n`);
    return 0;
  }
  // `explain CODE` (RFC 0112 D7). An unknown code writes nothing, to either stream.
  if (argv.length === 2 && argv[0] === 'explain') {
    const line = explainLine(CATALOGUE, argv[1]);
    if (line === null) return 1;
    io.stdout.write(`${line}\n`);
    return 0;
  }
  // `check --module FILE` (RFC 0117 MD5) takes the path rule of `check FILE`, so the flag is dropped here.
  const args = argv[0] === 'check' && argv[1] === '--module' ? ['check', ...argv.slice(2)] : argv;
  // The source-file rule comes first. The path is not read, so a missing file gives the same record.
  const [sub, path] = args;
  if (isFileCommand(sub) && path !== undefined && !isSourceFile(path)) {
    io.stderr.write(`${toJsonLine(notSourceFile())}\n`);
    return 1;
  }
  if (isCompileCommand(args)) {
    // ponytail: see the note at the top of this file.
    io.stderr.write('glyphc: no front end yet\n');
    return 2;
  }
  io.stderr.write(`${USAGE}\n`);
  return 2;
}

// The one record for a path that does not end in .gl (RFC 0011 section 5). The file is not read,
// so the span is the start of the file. The words of E0010 are in spec/errors.json (RFC 0112 D7).
function notSourceFile(): Diagnostic {
  return { code: 'E0010', span: { start: 0, end: 0 } };
}

function isFileCommand(sub: string | undefined): boolean {
  return sub === 'check' || sub === 'run' || sub === 'build';
}

// True for `check FILE`, `run FILE` and `build FILE -o OUT`, where FILE is a source file.
// Anything else is a usage error for now.
function isCompileCommand(argv: readonly string[]): boolean {
  const [sub, path] = argv;
  if (path === undefined || !isSourceFile(path)) return false;
  if (sub === 'check' || sub === 'run') return argv.length === 2;
  if (sub === 'build') {
    const out = argv[3];
    return argv.length === 4 && argv[2] === '-o' && out !== undefined && out.length > 0;
  }
  return false;
}
