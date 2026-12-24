import { useFormattingLocale } from "~/i18n/I18nProvider";

/** How a workbook's save date reads. */
export const useSaveDate = () =>
  new Intl.DateTimeFormat(useFormattingLocale(), { dateStyle: "medium", timeStyle: "short" });
