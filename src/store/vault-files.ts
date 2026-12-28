import type { Vault } from "obsidian";
import type { Files } from "./progress-log";

/**
 * File access for the log. Vault files are written through the vault, so Obsidian and its sync
 * notice at once; the adapter covers the rest, including the hidden plugin folder.
 */
export class VaultFiles implements Files {
  constructor(private vault: Vault) {}

  exists(path: string): Promise<boolean> {
    return this.vault.adapter.exists(path);
  }

  async mkdir(path: string): Promise<void> {
    await this.vault.createFolder(path);
  }

  list(path: string): Promise<{ files: string[]; folders: string[] }> {
    return this.vault.adapter.list(path);
  }

  read(path: string): Promise<string> {
    return this.vault.adapter.read(path);
  }

  async write(path: string, text: string): Promise<void> {
    const file = this.vault.getFileByPath(path);
    if (file) await this.vault.modify(file, text);
    else if (await this.exists(path)) await this.vault.adapter.write(path, text);
    else await this.vault.create(path, text);
  }

  rename(from: string, to: string): Promise<void> {
    return this.vault.adapter.rename(from, to);
  }
}
