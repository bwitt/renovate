import upath from 'upath';
import { logger } from '../../../logger/index.ts';
import { regEx } from '../../../util/regex.ts';
import { PuppetForgeDatasource } from '../../datasource/puppet-forge/index.ts';
import type { PackageDependency, PackageFileContent } from '../types.ts';
import { extractFixturesYml } from './fixtures.ts';
import { parseGitDependency } from './git-dependency.ts';
import { extractMetadataJson } from './metadata.ts';
import { parsePuppetfile } from './puppetfile-parser.ts';
import type { PuppetfileModule } from './types.ts';

function parseForgeDependency(
  module: PuppetfileModule,
  forgeUrl: string | null,
): PackageDependency {
  const dep: PackageDependency = {
    depName: module.name,
    datasource: PuppetForgeDatasource.id,
    packageName: module.name,
    currentValue: module.version,
  };

  if (forgeUrl) {
    dep.registryUrls = [forgeUrl];
  }

  return dep;
}

const fixturesFileRegex = regEx(/^\.fixtures\.ya?ml$/);

function isGitModule(module: PuppetfileModule): boolean {
  return module.tags?.has('git') ?? false;
}

export function extractPackageFile(
  content: string,
  packageFile?: string,
): PackageFileContent | null {
  logger.trace('puppet.extractPackageFile()');

  if (packageFile && upath.basename(packageFile) === 'metadata.json') {
    return extractMetadataJson(content, packageFile);
  }

  if (packageFile && fixturesFileRegex.test(upath.basename(packageFile))) {
    return extractFixturesYml(content, packageFile);
  }

  const puppetFile = parsePuppetfile(content);
  const deps: PackageDependency[] = [];

  for (const forgeUrl of puppetFile.getForges()) {
    for (const module of puppetFile.getModulesOfForge(forgeUrl)) {
      let packageDependency: PackageDependency;

      if (isGitModule(module)) {
        packageDependency = parseGitDependency(module);
      } else {
        packageDependency = parseForgeDependency(module, forgeUrl);
      }

      if (module.skipReason) {
        // the PuppetfileModule skip reason is dominant over the packageDependency skip reason
        packageDependency.skipReason = module.skipReason;
      }

      deps.push(packageDependency);
    }
  }

  return deps.length ? { deps } : null;
}
