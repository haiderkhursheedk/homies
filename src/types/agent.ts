export interface ProviderStatus {
  name: string;
  binary: string;
  is_installed: boolean;
  path: string | null;
}

export type CharacterName = "ethan" | "luna" | "farza" | "haider";
export type CharacterSize = "small" | "medium" | "large";
