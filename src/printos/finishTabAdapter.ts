import { parseCopiesText } from './parsers';
import { PRINTOS_IDS, byId } from './selectors';

export interface FinishTabSnapshot {
  leadInSheets: number | null;
  leadOutSheets: number | null;
  printingSequence: string | null;
  dieCutInputInks: string | null;
  dieCutOutputInks: string | null;
}

function readText(doc: Document, id: string): string | null {
  const text = byId(doc, id)?.textContent?.trim();
  return text ? text : null;
}

export function readFinishTabSnapshot(doc: Document): FinishTabSnapshot {
  try {
    const leadInText =
      readText(doc, PRINTOS_IDS.finishLeadInSheetsValue) ??
      readText(doc, PRINTOS_IDS.finishLeadInSheetsRow);
    const leadOutText =
      readText(doc, PRINTOS_IDS.finishLeadOutSheetsValue) ??
      readText(doc, PRINTOS_IDS.finishLeadOutSheetsRow);

    return {
      leadInSheets: parseCopiesText(leadInText),
      leadOutSheets: parseCopiesText(leadOutText),
      printingSequence:
        readText(doc, PRINTOS_IDS.finishPrintingSequenceValue) ??
        readText(doc, PRINTOS_IDS.finishPrintingSequenceImage),
      dieCutInputInks: readText(
        doc,
        PRINTOS_IDS.finishDieCutInputInksValue,
      ),
      dieCutOutputInks: readText(
        doc,
        PRINTOS_IDS.finishDieCutOutputInksValue,
      ),
    };
  } catch {
    return {
      leadInSheets: null,
      leadOutSheets: null,
      printingSequence: null,
      dieCutInputInks: null,
      dieCutOutputInks: null,
    };
  }
}
