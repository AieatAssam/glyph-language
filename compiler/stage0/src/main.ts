// Entry point for stage0. bin/glyphc runs this file when compiler/ACTIVE says stage0.
//
// `run FILE` and `build FILE -o OUT` on a source file that the walking skeleton compiles (RFC 0014
// subtask 6, stage 3; RFC 0020 subtask 18) are compiled, and run or written. `check FILE` on a source
// file goes through the front end and the checker (check.ts): its first record goes to standard error
// with exit 1, and a clean file exits 0 with no output (RFC 0004 sections 2 and 3; RFC 0109 subtask 20).
// Every other argument list, and every `run` of a program the skeleton does not compile, goes to cli.ts.
//
// ponytail: a `run` of a program outside the skeleton still gets cli.ts's "no front end yet" and exit 2.
// A `build` of one gets the compile reason on standard error and exit 1, since the reason is the only
// useful output. Ceiling: `run` and `build` generate only the forms codegen.ts names in its ponytail.
// Upgrade path: the codegen RFC that generates the rest of the kernel and then the standard library.
// `run` and `build` compile the entry with the modules its `use` lines name (RFC 0117 MD8), through
// modules/program.ts; a file with no `use` line compiles as it did before.
import { Buffer } from 'node:buffer';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { checkFileRecord } from './check.ts';
import { run as runCli } from './cli.ts';
import { compileProgram } from './modules/program.ts';
import { isSourceFile } from './source-file.ts';
import { run as runWasm } from '../../../toolkit/run.ts';

// Reads a source file for the gate (RFC 0117 MD6). A path that cannot be read is absent.
function readSource(path: string): Buffer | undefined {
  try {
    return Buffer.from(readFileSync(path));
  } catch {
    return undefined;
  }
}

async function main(argv: string[]): Promise<number> {
  // `check --module FILE` (RFC 0117 MD5) is `check FILE` with the module flag set.
  const moduleFlag = argv[0] === 'check' && argv[1] === '--module';
  const args = moduleFlag ? ['check', ...argv.slice(2)] : argv;
  const [sub, path] = args;
  if (sub === 'check' && args.length === 2 && isSourceFile(path) && existsSync(path)) {
    const line = checkFileRecord(path, Buffer.from(readFileSync(path)), readSource, moduleFlag);
    if (line !== null) {
      process.stderr.write(`${line}\n`);
      return 1;
    }
    return 0;
  }
  if (sub === 'run' && argv.length === 2 && isSourceFile(path) && existsSync(path)) {
    const compiled = compileProgram({ path, source: Buffer.from(readFileSync(path)) }, readSource);
    if ('wasm' in compiled) {
      const r = await runWasm(compiled.wasm);
      process.stdout.write(r.stdout);
      process.stderr.write(r.stderr);
      return r.exitCode;
    }
    // A false or trapping example is a diagnostic, not a missing front end (RFC 0109 EX3).
    if (/^E0202 /.test(compiled.reason)) {
      process.stderr.write(`glyphc: ${compiled.reason}\n`);
      return 1;
    }
  }
  if (sub === 'build' && argv.length === 4 && argv[2] === '-o' && argv[3] !== '' &&
      isSourceFile(path) && existsSync(path)) {
    const compiled = compileProgram({ path, source: Buffer.from(readFileSync(path)) }, readSource);
    if ('wasm' in compiled) {
      writeFileSync(argv[3], compiled.wasm);
      return 0;
    }
    process.stderr.write(`glyphc: ${compiled.reason}\n`);
    return 1;
  }
  return runCli(argv, { stdout: process.stdout, stderr: process.stderr });
}

main(process.argv.slice(2)).then((code) => {
  process.exitCode = code;
});
