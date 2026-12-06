import type { SkipReason } from '../../../types/index.ts';

export interface PuppetfileModule {
  name?: string;
  version?: string;
  tags?: Map<string, string>;
  /**
   * Source text of keyed values that are commit SHAs followed by a comment,
   * from the value's opening quote to the end of the line
   */
  shaSources?: Map<string, string>;
  skipReason?: SkipReason;
}
