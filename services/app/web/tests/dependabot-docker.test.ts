import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "../../../..");

// Dependabot fails with "No Dockerfiles nor Kubernetes YAML found" when a docker entry points at a folder without one.
test("every docker entry of dependabot.yml points at a folder with a Dockerfile", () => {
	const { updates } = Bun.YAML.parse(
		readFileSync(join(root, ".github/dependabot.yml"), "utf8"),
	) as {
		updates: { "package-ecosystem": string; directory: string }[];
	};
	const docker = updates.filter((u) => u["package-ecosystem"] === "docker");
	expect(docker.length).toBeGreaterThan(0);
	for (const u of docker)
		expect({
			directory: u.directory,
			dockerfile: existsSync(join(root, u.directory, "Dockerfile")),
		}).toEqual({ directory: u.directory, dockerfile: true });
});
