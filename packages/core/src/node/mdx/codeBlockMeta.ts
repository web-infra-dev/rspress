const META_ATTRIBUTE =
  /(?:^|\s)([\w-]+)=(?:"([^"]*)"|'([^']*)'|`([^`]*)`|([^\s]+))(?=\s|$)/g;

export function getCodeBlockMetaValue(meta: string | undefined, name: string) {
  if (!meta?.includes(`${name}=`)) return;

  for (const [
    ,
    key,
    doubleQuoted,
    singleQuoted,
    backtickQuoted,
    unquoted,
  ] of meta.matchAll(META_ATTRIBUTE)) {
    if (key === name) {
      return doubleQuoted ?? singleQuoted ?? backtickQuoted ?? unquoted;
    }
  }
}
