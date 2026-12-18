/**
 * Shared CLI wrapper for the verification commands.
 *
 * Exit codes:
 *   0  every check passed (skipped or unavailable checks do not fail a run)
 *   1  at least one check failed
 *   2  the run could not complete (bad arguments, unreachable RPC, missing evidence)
 */
import { createContext, parseArgs } from './context.ts';
import { formatJson, formatReport, hasFailure, type CheckGroup, type VerificationReport } from './report.ts';
import type { VerifyContext } from './context.ts';

export interface CommandDefinition {
  readonly title: string;
  readonly usage: string;
  readonly description: string;
  readonly groups: (context: VerifyContext) => Promise<CheckGroup[]>;
}

export async function runCommand(definition: CommandDefinition): Promise<void> {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : String(error)}`);
    printUsage(definition);
    process.exit(2);
  }

  if (options.help) {
    printUsage(definition);
    process.exit(0);
  }

  let context: VerifyContext;
  let groups: CheckGroup[];
  try {
    context = createContext(options);
    groups = await definition.groups(context);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`${definition.title}`);
    console.error('');
    console.error(`Could not complete verification: ${message}`);
    console.error('This is an infrastructure or input error, not a verification failure.');
    process.exit(2);
  }

  const report: VerificationReport = {
    title: definition.title,
    subtitle: definition.description,
    mode: context.mode,
    groups,
  };

  if (options.json) {
    console.log(formatJson(report));
  } else {
    console.log(formatReport(report));
  }

  process.exit(hasFailure(report) ? 1 : 0);
}

function printUsage(definition: CommandDefinition): void {
  console.log(definition.title);
  console.log('');
  console.log(definition.description);
  console.log('');
  console.log(`Usage: ${definition.usage} [options]`);
  console.log('');
  console.log('Options:');
  console.log('  --offline      verify the committed evidence file instead of the chain');
  console.log('  --rpc <url>    use a different Arc Testnet RPC endpoint');
  console.log('  --json         machine readable output');
  console.log('  --help         show this message');
}
