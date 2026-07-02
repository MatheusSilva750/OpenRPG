export const getModifier = (value) => Math.floor((value - 10) / 2);
export const formatMod = (value) => {
  const mod = getModifier(value);
  return mod >= 0 ? `+${mod}` : `${mod}`;
};
