import { useFormattingLocale } from "~/i18n/I18nProvider";

/** How a workbook's save date reads. To the second, since two saves can share a minute. */
export const useSaveDate = () =>
  new Intl.DateTimeFormat(useFormattingLocale(), { dateStyle: "medium", timeStyle: "medium" });
