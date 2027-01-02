// Stand-in for the first failing run of the tests.
export type Agent = string | null

export type SkillEvent =
  | { readonly kind: "started"; readonly agent: Agent }
  | { readonly kind: "reset"; readonly agent: Agent }
  | { readonly kind: "batch"; readonly agent: Agent }
  | { readonly kind: "committed"; readonly agent: Agent }
  | { readonly kind: "opened"; readonly agent: Agent; readonly skill: string }
  | {
      readonly kind: "editing"
      readonly agent: Agent
      readonly id: string
      readonly path: string
      readonly before: string | null
    }
  | {
      readonly kind: "edited"
      readonly agent: Agent
      readonly id: string
      readonly after: string
    }

export const damagedLog = ""
export const parseLog = (
  _text: string,
): ReadonlyArray<SkillEvent> | undefined => []
export const requiredSkills = (
  _path: string,
  _isNew: boolean,
): ReadonlyArray<string> => []
export const openSkills = (
  _events: ReadonlyArray<SkillEvent>,
  _agent: Agent,
): ReadonlySet<string> => new Set()
export const missingSkills = (
  _events: ReadonlyArray<SkillEvent>,
  _agent: Agent,
  _path: string,
  _isNew: boolean,
): ReadonlyArray<string> => []
export const editRefusal = (_path: string, _missing: ReadonlyArray<string>) =>
  ""
export const logFile = (directory: string, session: string) =>
  `${directory}/snoot-skills/${session}.jsonl`
export const runHook = () => {}
