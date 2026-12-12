/**
 * Central map of HP PrintOS Production Pro DOM identifiers.
 *
 * IDs are kept without the leading `#` so they can be passed straight to
 * `document.getElementById`. Several PrintOS IDs contain dots, which makes
 * them unsafe as raw CSS selectors (`#Job.Name_value_cp` means
 * "id=Job, class=Name_value_cp"). Prefer `byId` over `querySelector` for all
 * identifiers listed here.
 */
export const PRINTOS_IDS = {
  // Job card shell and header.
  jobPropertiesView: 'job_properties_view',
  jobProbTitle: 'job_prob_title',
  jobPropertiesTitle: 'job_prob_title',
  jobTitle: 'job_prob_title',
  jobName: 'Job.Name_value_cp',
  jobNameValue: 'Job.Name_value_cp',

  // Main YUI tabs and their content containers.
  generalAcc: 'General_acc',
  generalTab: 'General_acc',
  generalContainer: 'General_acc_container',
  generalAccContainer: 'General_acc_container',
  impositionAcc: 'Imposition_acc',
  impositionTab: 'Imposition_acc',
  impositionContainer: 'Imposition_acc_container',
  impositionAccContainer: 'Imposition_acc_container',
  finishAcc: 'Finish_acc',
  finishTab: 'Finish_acc',
  finishContainer: 'Finish_acc_container',
  finishAccContainer: 'Finish_acc_container',

  // General tab values.
  quantityBlockBody: 'QuantityBlock_body',
  isPrintByLengthRow: 'LnP_Job.IsPrintByLength_row_cp',
  isPrintByLengthRowCp: 'LnP_Job.IsPrintByLength_row_cp',
  isPrintByLengthValue: 'LnP_Job.IsPrintByLength_value_cp',
  isPrintByLengthValueCp: 'LnP_Job.IsPrintByLength_value_cp',
  defaultCopiesStringValue: 'Job.DefaultCopies_stringValue',
  defaultCopiesInput: 'Job.DefaultCopies',
  totalLengthStringValue: 'LnP_Job.TotalLength_stringValue',

  // Imposition tab values.
  autoStepAndRepeatRow: 'LnP_Layout.AutoStepAndRepeat_row_cp',
  autoStepAndRepeatValue: 'LnP_Layout.AutoStepAndRepeat_value_cp',
  autoStepAndRepeatCheckbox: 'LnP_Layout.AutoStepAndRepeat_value_cp_checkBox',
  stepColumnsRow: 'LnP_Step.Columns_row_cp',
  stepColumnsValue: 'LnP_Step.Columns_value_cp',
  stepRowsInput: 'LnP_Step.Rows',
  actualRepeatAreaWidthValue: 'LnP_Preview.ActualRepeatArea.Width_value',
  previewArea: 'previewArea',
  previewAreaBody: 'previewAreaBody',
  previewImg: 'preview_img',
  showThumbnailsCheckbox: 'LnP_Preview.ShowThumbnails',
  popupsDiv: 'popups_div',

  // Finish tab rows and values (sampled in cuts.txt).
  dieCutLayoutBlockBody: 'DieCutLayoutBlock_body',
  finishLeadInSheetsRow: 'Finishing.LeadInSheets_row_cp',
  leadInSheetsRow: 'Finishing.LeadInSheets_row_cp',
  finishLeadInSheetsValueCp: 'Finishing.LeadInSheets_value_cp',
  finishLeadInSheetsCheckbox: 'Finishing.LeadInSheets_value_cp_left_checkBox',
  finishLeadInSheetsValue: 'Finishing.LeadInSheets_value_cp_right',
  leadInSheetsValue: 'Finishing.LeadInSheets_value_cp_right',
  finishLeadInSheetsInput: 'Finishing.LeadInSheets',
  finishLeadOutSheetsRow: 'Finishing.LeadOutSheets_row_cp',
  leadOutSheetsRow: 'Finishing.LeadOutSheets_row_cp',
  finishLeadOutSheetsValueCp: 'Finishing.LeadOutSheets_value_cp',
  finishLeadOutSheetsCheckbox: 'Finishing.LeadOutSheets_value_cp_left_checkBox',
  finishLeadOutSheetsValue: 'Finishing.LeadOutSheets_value_cp_right',
  leadOutSheetsValue: 'Finishing.LeadOutSheets_value_cp_right',
  finishLeadOutSheetsInput: 'Finishing.LeadOutSheets',
  finishPrintingSequenceRow: 'Finishing.PrintingSequenceImage_row_cp',
  printingSequenceRow: 'Finishing.PrintingSequenceImage_row_cp',
  finishPrintingSequenceValue: 'Finishing.PrintingSequenceImage_value_cp',
  printingSequenceValue: 'Finishing.PrintingSequenceImage_value_cp',
  finishPrintingSequenceImage: 'Finishing.PrintingSequenceImage_valueImage',
  finishDieCutInputInksRow: 'Finishing.DieCutInputInks_row_cp',
  dieCutInputInksRow: 'Finishing.DieCutInputInks_row_cp',
  finishDieCutInputInksValue: 'Finishing.DieCutInputInks_value_cp',
  dieCutInputInksValue: 'Finishing.DieCutInputInks_value_cp',
  finishDieCutOutputInksRow: 'Finishing.DieCutOutputInks_row_cp',
  dieCutOutputInksRow: 'Finishing.DieCutOutputInks_row_cp',
  finishDieCutOutputInksValue: 'Finishing.DieCutOutputInks_value_cp',
  dieCutOutputInksValue: 'Finishing.DieCutOutputInks_value_cp',
  finishCreaseLineInputInksRow: 'Finishing.CreaseLineInputInks_row_cp',
  creaseLineInputInksRow: 'Finishing.CreaseLineInputInks_row_cp',
  finishCreaseLineInputInksValue: 'Finishing.CreaseLineInputInks_value_cp',
  creaseLineInputInksValue: 'Finishing.CreaseLineInputInks_value_cp',
  finishPrintProofRow: 'Finishing.PrintProof_row_cp',
  printProofRow: 'Finishing.PrintProof_row_cp',
  finishPrintProofValue: 'Finishing.PrintProof_value_cp',
  printProofValue: 'Finishing.PrintProof_value_cp',

  // Short aliases for consumers that do not need the `...Row` suffix.
  jobProperties: 'job_properties_view',
  general: 'General_acc',
  imposition: 'Imposition_acc',
  finish: 'Finish_acc',
  quantityBody: 'QuantityBlock_body',
  stepColumns: 'LnP_Step.Columns_value_cp',
  repeatAreaWidth: 'LnP_Preview.ActualRepeatArea.Width_value',
  finishLeadInSheets: 'Finishing.LeadInSheets_row_cp',
  finishLeadOutSheets: 'Finishing.LeadOutSheets_row_cp',
  finishPrintingSequence: 'Finishing.PrintingSequenceImage_row_cp',
  finishDieCutInputInks: 'Finishing.DieCutInputInks_row_cp',
  finishDieCutOutputInks: 'Finishing.DieCutOutputInks_row_cp',
} as const;

type PrintOsIdKey = keyof typeof PRINTOS_IDS;

export const PRINTOS_SELECTORS = Object.fromEntries(
  Object.entries(PRINTOS_IDS).map(([key, id]) => [key, `#${id}`] as const),
) as {
  readonly [Key in PrintOsIdKey]: `#${(typeof PRINTOS_IDS)[Key]}`;
};

/**
 * Safe `getElementById` wrapper. PrintOS IDs contain dots, so this avoids the
 * CSS-escaping pitfalls of `document.querySelector('#...')`.
 */
export function byId(doc: Document, id: string): HTMLElement | null {
  try {
    return doc.getElementById(id);
  } catch {
    return null;
  }
}
