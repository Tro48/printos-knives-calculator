export interface UpdateState {
  currentVersion: string;
  latestVersion: string | null;
  hasUpdate: boolean;
  releaseUrl: string | null;
  zipAssetUrl: string | null;
  checkedAt: number | null;
}

export const DEFAULT_UPDATE_STATE: UpdateState = {
  currentVersion: '1.2.2',
  latestVersion: null,
  hasUpdate: false,
  releaseUrl: null,
  zipAssetUrl: null,
  checkedAt: null,
};
