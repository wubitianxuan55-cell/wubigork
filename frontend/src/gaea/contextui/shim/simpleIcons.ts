// P0 shim for 'simple-icons': only the two brand marks the vendor tree uses.
export interface SimpleIcon { title: string; hex: string; path: string; slug: string }

function icon(title: string, hex: string): SimpleIcon {
  return { title, hex, slug: title.toLowerCase(), path: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z' }
}

export const siDeepseek = icon('DeepSeek', '4D6BFE')
export const siGithub = icon('GitHub', '181717')
