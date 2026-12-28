import { plainTitle } from './_etsy-listings'

/** What a buyer picked or typed for one item. Personalization answers have property 54, one entry per question. */
export interface Variation { property_id?: number | null; question_id?: number | null; formatted_name?: string | null; formatted_value?: string | null }
export interface Answer { name: string; value: string }

const isPersonal = (v: Variation) => v.property_id === 54 || v.question_id != null
/** Etsy's own filler for an optional question the buyer left empty. */
const EMPTY = /^not requested on this item\.?$/i
const read = (list: Variation[]) => list.map((v) => ({ name: plainTitle(v.formatted_name || ''), value: plainTitle(v.formatted_value || '') })).filter((a) => a.value && !EMPTY.test(a.value))

export const personalization = (list?: Variation[] | null): Answer[] => read((list || []).filter(isPersonal)).map((a) => ({ ...a, name: a.name || 'Personalization' }))
/** The normal choices, such as size and color. */
export const options = (list?: Variation[] | null): Answer[] => read((list || []).filter((v) => !isPersonal(v)))
