import { createContext, useContext } from "react";
import { english } from "./deskLanguage";

export const DeskText = createContext(english);

export function useDeskText() {
  return useContext(DeskText);
}
