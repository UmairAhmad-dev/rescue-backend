// Read only the compiled questionnaire and pure engine, never the database.
import {questions, version, evaluate, submission} from '../dist/modules/triage/engine.js'
const rows = []
function enumerate(index, answers) {
  const field = questions[index]
  if (!field) {
    submission.parse({answers, checkRevision:1, ruleVersion:version})
    const result = evaluate(answers)
    rows.push({answers, target:result.ruleCode==='R12'?null:result.suggestedSeverity,
      baseline:result.suggestedSeverity, matches:result.matchedCodes})
    return
  }
  enumerate(index+1, answers)
  if (!field.when || answers.accidentType===field.when) {
    for (const value of field.options) enumerate(index+1, {...answers,[field.code]:value})
  }
}
enumerate(0,{})
process.stdout.write(JSON.stringify({questions,version,rows}))
