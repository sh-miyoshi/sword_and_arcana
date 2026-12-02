export function translate (key, ...args) {
  const message = { translate: `sword_and_arcana.${key}` }
  if (args.length > 0) message.with = args.map(String)
  return message
}
