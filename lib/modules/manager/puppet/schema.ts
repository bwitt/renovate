import { z } from 'zod/v4';
import {
  Json,
  LooseArray,
  LooseRecord,
  Yaml,
} from '../../../util/schema-utils/index.ts';

export const PuppetModuleMetadata = Json.pipe(
  z.object({
    dependencies: LooseArray(
      z.object({
        name: z.string(),
        version_requirement: z.string().optional(),
      }),
    ).default([]),
  }),
);

// a fixture is either the repo itself, or a hash of options
const PuppetFixture = z.union([
  z.string().transform((repo) => ({ repo, ref: undefined, scm: undefined })),
  z
    .object({
      repo: z.string(),
      ref: z.union([z.string(), z.number()]).transform(String).optional(),
      tag: z.union([z.string(), z.number()]).transform(String).optional(),
      scm: z.string().optional(),
    })
    .transform(({ repo, ref, tag, scm }) => ({ repo, ref: ref ?? tag, scm })),
]);

export const PuppetFixtures = Yaml.pipe(
  z.object({
    fixtures: z.object({
      forge_modules: LooseRecord(PuppetFixture).catch({}),
      repositories: LooseRecord(PuppetFixture).catch({}),
    }),
  }),
);
