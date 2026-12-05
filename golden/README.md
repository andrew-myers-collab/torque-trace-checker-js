# Golden cases

Each folder holds the inputs (`traces.csv`, `joints.json`) and the output of the original Python tool
`torque-trace-checker` for these commands: `check` (text, json, csv), `check --only-nok`, and `summary`
(text, json, csv). `check.exit` is the exit code of `check`; `check.stderr` is its count line.
The tests in `tests/golden.test.js` compare the port with these files.

| Case | Content |
|---|---|
| `clean` | The 54 traces of the sample data that pass. No NOK trace, exit 0, Cp and Cpk for J1. |
| `defects` | The full sample data (60 traces, 6 planted defects, exit 1). |
| `edge` | Hand-built traces: a short trace (TQ002), time not increasing (TQ003), no snug (TQ010), snug at the first sample with a torque tie, a short rise (TQ022), a joint without optional keys, and 26 equal traces (sd = 0). |

All data is synthetic.
