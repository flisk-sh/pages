import { existsSync } from "node:fs";
import { join } from "node:path";

// Programs these scripts start are looked up in fixed system folders, never through the PATH variable, so a
// writable folder on the PATH cannot put another program in their place.
const FOLDERS = ["/usr/bin", "/bin", "/usr/local/bin", "/opt/homebrew/bin"];

/** The full path of a system program such as git, gh or sh. */
export function tool(name: "git" | "gh" | "sh"): string {
	for (const dir of FOLDERS) {
		const path = join(dir, name);
		if (existsSync(path)) return path;
	}
	throw new Error(`${name} is not installed in ${FOLDERS.join(", ")}`);
}
