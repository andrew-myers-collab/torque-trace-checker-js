'use strict';
const path = require('node:path');
const report = require('./report');
const rules = require('./rules');
const summary = require('./summary');
const { InputError } = require('./errors');
const { readTraces, readJoints, checkJoints } = require('./readers');

const FORMATS = ['text', 'json', 'csv'];
const USAGE = 'usage: torquecheck {check,summary,demo} TRACES.csv --joints JOINTS.json '
  + '[--format {text,json,csv}] [--only-nok]';
const ROOT = path.join(__dirname, '..');

// A usage problem. The exit code is 2, like argparse.
class UsageError extends Error {}

// Split argv into { command, traces, joints, format, onlyNok }.
function parseArgs(argv) {
  const [command, ...rest] = argv;
  if (command === undefined) throw new UsageError('the following arguments are required: command');
  if (!['check', 'summary', 'demo', 'plot'].includes(command)) {
    throw new UsageError(`argument command: invalid choice: '${command}' (choose from 'check', 'summary', 'demo')`);
  }
  const args = { command, traces: null, joints: null, format: 'text', onlyNok: false };
  if (command === 'demo') {
    if (rest.length) throw new UsageError('unrecognized arguments: ' + rest.join(' '));
    return args;
  }
  const extra = [];
  for (let i = 0; i < rest.length; i++) {
    let arg = rest[i];
    let inline = null;
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    if (eq > 0) [arg, inline] = [arg.slice(0, eq), arg.slice(eq + 1)];
    const value = () => {
      const v = inline !== null ? inline : rest[++i];
      if (v === undefined) throw new UsageError(`argument ${arg}: expected one argument`);
      return v;
    };
    if (arg === '--joints') {
      args.joints = value();
    } else if (arg === '--format' && command !== 'plot') {
      args.format = value();
      if (!FORMATS.includes(args.format)) {
        throw new UsageError(`argument --format: invalid choice: '${args.format}' (choose from 'text', 'json', 'csv')`);
      }
    } else if (arg === '--only-nok' && command === 'check') {
      args.onlyNok = true;
    } else if (arg.startsWith('--') && command !== 'plot') {
      throw new UsageError('unrecognized arguments: ' + arg);
    } else {
      extra.push(arg);
    }
  }
  if (command === 'plot') return args;
  if (extra.length === 0) throw new UsageError('the following arguments are required: TRACES.csv');
  if (extra.length > 1) throw new UsageError('unrecognized arguments: ' + extra.slice(1).join(' '));
  if (args.joints === null) throw new UsageError('the following arguments are required: --joints');
  args.traces = extra[0];
  return args;
}

function load(args) {
  const traces = readTraces(args.traces);
  const windows = readJoints(args.joints);
  checkJoints(traces, windows);
  return { windows, results: rules.evaluateAll(traces, windows) };
}

function runCheck(args, io) {
  const { results } = load(args);
  const shown = args.onlyNok ? results.filter((r) => !r.ok) : results;
  const render = { text: report.checkText, json: report.checkJson, csv: report.checkCsv }[args.format];
  io.out(render(shown));
  const nok = results.filter((r) => !r.ok).length;
  io.err(`${results.length} traces, ${nok} NOK\n`);
  return nok ? 1 : 0;
}

function runSummary(args, io) {
  const { windows, results } = load(args);
  const render = { text: report.summaryText, json: report.summaryJson, csv: report.summaryCsv }[args.format];
  io.out(render(summary.summarize(results, windows)));
  return 0;
}

// Run check (NOK only) and summary on the sample data.
function runDemo(io) {
  const common = {
    traces: path.join(ROOT, 'samples', 'traces.csv'),
    joints: path.join(ROOT, 'samples', 'joints.json'),
    format: 'text',
  };
  const steps = [
    ['check', () => runCheck({ ...common, onlyNok: true }, io), [0, 1]], // 1 means NOK traces found
    ['summary', () => runSummary(common, io), [0]],
  ];
  for (const [name, run, allowed] of steps) {
    const code = run();
    if (!allowed.includes(code)) {
      io.err(`demo step failed: ${name} (exit ${code})\n`);
      return code;
    }
  }
  return 0;
}

// Run the CLI. io = { out(text), err(text) }. Returns the exit code.
function main(argv, io) {
  try {
    if (argv[0] === '-h' || argv[0] === '--help') {
      io.out(USAGE + '\n');
      return 0;
    }
    const args = parseArgs(argv);
    if (args.command === 'plot') {
      throw new InputError('TQ001', 'the plot command is not part of this port');
    }
    if (args.command === 'demo') return runDemo(io);
    return args.command === 'check' ? runCheck(args, io) : runSummary(args, io);
  } catch (err) {
    if (err instanceof UsageError) {
      io.err(`${USAGE}\ntorquecheck: error: ${err.message}\n`);
      return 2;
    }
    if (err instanceof InputError) {
      io.err(`error ${err.code}: ${err.message}\n`);
      return 2;
    }
    throw err;
  }
}

module.exports = { main, parseArgs };
