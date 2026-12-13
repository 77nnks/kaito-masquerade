// 差し替え素材(画像生成で作った絵、録音した効果音)の一覧。
// public/assets/manifest.json に載っているものだけを使い、載っていなければコードで描いた絵・合成音を使う。
export interface AssetManifest {
  images: Record<string, string>; // キー → public/assets からのパス
  sfx: Record<string, string>;
}

let manifest: AssetManifest = { images: {}, sfx: {} };

export async function loadAssets(): Promise<void> {
  try {
    const res = await fetch("/assets/manifest.json");
    if (res.ok) {
      const m = (await res.json()) as Partial<AssetManifest>;
      manifest = { images: m.images ?? {}, sfx: m.sfx ?? {} };
    }
  } catch {
    // 素材なしで動く
  }
}

export function imageUrl(key: string): string | null {
  const p = manifest.images[key];
  return p ? `/assets/${p}` : null;
}

export function sfxUrl(key: string): string | null {
  const p = manifest.sfx[key];
  return p ? `/assets/${p}` : null;
}
