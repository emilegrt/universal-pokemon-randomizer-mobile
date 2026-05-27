import { crc32 } from './crc32.js';

const VERSION = 322;

function bit(...bools) {
  let r = 0;
  for (let i = 0; i < bools.length; i++) if (bools[i]) r |= (1 << i);
  return r;
}

function levelByte(modified, modifier) {
  const clamped = Math.min(50, Math.max(-50, modifier ?? 0));
  return (modified ? 0x80 : 0) | ((clamped + 50) & 0x7F);
}

export const DEFAULT_SETTINGS = {
  // Byte 0 – general
  changeImpossibleEvolutions: false,
  updateMoves: false,
  updateMovesLegacy: false,
  randomizeTrainerNames: false,
  randomizeTrainerClassNames: false,
  makeEvolutionsEasier: false,
  removeTimeBasedEvolutions: false,

  // Byte 1 – base stats
  baseStatsFollowEvolutions: false,
  baseStatisticsMod: 'UNCHANGED',        // UNCHANGED | SHUFFLE | RANDOM
  standardizeEXPCurves: false,
  updateBaseStats: false,
  baseStatsFollowMegaEvolutions: false,
  assignEvoStatsRandomly: false,

  // Byte 2 – types
  typesMod: 'UNCHANGED',                 // UNCHANGED | RANDOM_FOLLOW_EVOLUTIONS | COMPLETELY_RANDOM
  raceMode: false,
  blockBrokenMoves: false,
  limitPokemon: false,
  typesFollowMegaEvolutions: false,
  dualTypeOnly: false,

  // Byte 3 – abilities
  abilitiesMod: 'UNCHANGED',            // UNCHANGED | RANDOMIZE
  allowWonderGuard: false,
  abilitiesFollowEvolutions: false,
  banTrappingAbilities: false,
  banNegativeAbilities: false,
  banBadAbilities: false,
  abilitiesFollowMegaEvolutions: false,

  // Byte 4 – starters
  startersMod: 'UNCHANGED',             // UNCHANGED | CUSTOM | COMPLETELY_RANDOM | RANDOM_WITH_TWO_EVOLUTIONS
  randomizeStartersHeldItems: false,
  banBadRandomStarterHeldItems: false,
  allowStarterAltFormes: false,

  // Bytes 5-10 – custom starters (1-based pokemon index, 0 = not set)
  customStarter1: 0,
  customStarter2: 0,
  customStarter3: 0,

  // Byte 11 – movesets
  movesetsMod: 'UNCHANGED',             // UNCHANGED | COMPLETELY_RANDOM | RANDOM_PREFER_SAME_TYPE | METRONOME_ONLY
  startWithGuaranteedMoves: false,
  reorderDamagingMoves: false,
  guaranteedMoveCount: 2,               // 2..5

  // Byte 12
  movesetsForceGoodDamaging: false,
  movesetsGoodDamagingPercent: 0,

  // Byte 13 – trainers
  trainersMod: 'UNCHANGED',             // UNCHANGED | RANDOM | DISTRIBUTED | MAINPLAYTHROUGH | TYPE_THEMED | TYPE_THEMED_ELITE4_GYMS

  // Byte 14
  trainersForceFullyEvolved: false,
  trainersForceFullyEvolvedLevel: 30,

  // Byte 15 – wild pokemon
  wildPokemonMod: 'UNCHANGED',          // UNCHANGED | RANDOM | AREA_MAPPING | GLOBAL_MAPPING
  wildPokemonRestrictionMod: 'NONE',    // NONE | SIMILAR_STRENGTH | CATCH_EM_ALL | TYPE_THEME_AREAS
  useTimeBasedEncounters: false,

  // Byte 16
  useMinimumCatchRate: false,
  blockWildLegendaries: false,
  wildRestrictionSimilarStrength: false,
  randomizeWildPokemonHeldItems: false,
  banBadRandomWildPokemonHeldItems: false,
  balanceShakingGrass: false,

  // Byte 17 – static pokemon
  staticPokemonMod: 'UNCHANGED',        // UNCHANGED | RANDOM_MATCHING | COMPLETELY_RANDOM | SIMILAR_STRENGTH
  limitMainGameLegendaries: false,
  limit600: false,
  allowStaticAltFormes: false,
  swapStaticMegaEvos: false,

  // Byte 18 – TMs/HMs
  tmsHmsCompatibilityMod: 'UNCHANGED',  // UNCHANGED | RANDOM_PREFER_TYPE | COMPLETELY_RANDOM | FULL
  tmsMod: 'UNCHANGED',                  // UNCHANGED | RANDOM
  tmLevelUpMoveSanity: false,
  keepFieldMoveTMs: false,

  // Byte 19
  fullHMCompat: false,
  tmsFollowEvolutions: false,
  tutorFollowEvolutions: false,

  // Byte 20
  tmsForceGoodDamaging: false,
  tmsGoodDamagingPercent: 0,

  // Byte 21 – move tutors
  moveTutorsCompatibilityMod: 'UNCHANGED', // UNCHANGED | RANDOM_PREFER_TYPE | COMPLETELY_RANDOM | FULL
  moveTutorMovesMod: 'UNCHANGED',          // UNCHANGED | RANDOM
  tutorLevelUpMoveSanity: false,
  keepFieldMoveTutors: false,

  // Byte 22
  tutorsForceGoodDamaging: false,
  tutorsGoodDamagingPercent: 0,

  // Byte 23 – in-game trades
  inGameTradesMod: 'UNCHANGED',         // UNCHANGED | RANDOMIZE_GIVEN | RANDOMIZE_GIVEN_AND_REQUESTED
  randomizeInGameTradesItems: false,
  randomizeInGameTradesIVs: false,
  randomizeInGameTradesNicknames: false,
  randomizeInGameTradesOTs: false,

  // Byte 24 – field items
  fieldItemsMod: 'UNCHANGED',           // UNCHANGED | SHUFFLE | RANDOM | RANDOM_EVEN
  banBadRandomFieldItems: false,

  // Byte 25 – move data
  randomizeMovePowers: false,
  randomizeMoveAccuracies: false,
  randomizeMovePPs: false,
  randomizeMoveTypes: false,
  randomizeMoveCategory: false,
  correctStaticMusic: false,

  // Byte 26 – evolutions
  evolutionsMod: 'UNCHANGED',           // UNCHANGED | RANDOM | RANDOM_EVERY_LEVEL
  evosSimilarStrength: false,
  evosSameTyping: false,
  evosMaxThreeStages: false,
  evosForceChange: false,
  evosAllowAltFormes: false,

  // Byte 27 – trainer misc
  trainersUsePokemonOfSimilarStrength: false,
  rivalCarriesStarterThroughout: false,
  trainersMatchTypingDistribution: false,
  trainersBlockLegendaries: false,
  trainersBlockEarlyWonderGuard: false,
  swapTrainerMegaEvos: false,
  shinyChance: false,
  betterTrainerMovesets: false,

  // Bytes 28-31 – generation restrictions bitmask
  genRestrictions: 0,

  // Bytes 32-35 – misc tweaks bitmask
  miscTweaks: 0,

  // Byte 36 – trainer level modifier
  trainersLevelModified: false,
  trainersLevelModifier: 0,             // -50..+50

  // Byte 37 – shop items
  shopItemsMod: 'UNCHANGED',            // UNCHANGED | SHUFFLE | RANDOM
  banBadRandomShopItems: false,
  banRegularShopItems: false,
  banOPShopItems: false,
  balanceShopPrices: false,
  guaranteeEvolutionItems: false,

  // Byte 38 – wild level modifier
  wildLevelsModified: false,
  wildLevelModifier: 0,

  // Byte 39 – exp curve + broken move blocks
  expCurveMod: 'LEGENDARIES',           // LEGENDARIES | STRONG_LEGENDARIES | ALL
  blockBrokenMovesetMoves: false,
  blockBrokenTMMoves: false,
  blockBrokenTutorMoves: false,
  allowTrainerAlternateFormes: false,
  allowWildAltFormes: false,

  // Byte 40 – double battle / additional pokemon
  doubleBattleMode: false,
  additionalBossTrainerPokemon: 0,      // 0..6
  additionalImportantTrainerPokemon: 0,
  weighDuplicateAbilitiesTogether: false,

  // Byte 41 – additional regular / aura
  additionalRegularTrainerPokemon: 0,
  auraMod: 'UNCHANGED',                 // UNCHANGED | RANDOM | SAME_STRENGTH
  evolutionMovesForAll: false,
  guaranteeXItems: false,

  // Byte 42 – totem pokemon
  totemPokemonMod: 'UNCHANGED',         // UNCHANGED | RANDOM | SIMILAR_STRENGTH
  allyPokemonMod: 'UNCHANGED',          // UNCHANGED | RANDOM | SIMILAR_STRENGTH
  randomizeTotemHeldItems: false,
  allowTotemAltFormes: false,

  // Byte 43 – totem level modifier
  totemLevelsModified: false,
  totemLevelModifier: 0,

  // Bytes 44-46
  updateBaseStatsToGeneration: 0,
  updateMovesToGeneration: 0,
  selectedEXPCurve: 0,

  // Byte 47 – static level modifier
  staticLevelModified: false,
  staticLevelModifier: 0,

  // Byte 48 – trainer held items
  randomizeHeldItemsForBossTrainers: false,
  randomizeHeldItemsForImportantTrainers: false,
  randomizeHeldItemsForRegularTrainers: false,
  consumableItemsOnlyForTrainers: false,
  sensibleItemsOnlyForTrainers: false,
  highestLevelOnlyGetsItems: false,
  ensureTwoAbilities: false,

  // Byte 49 – pickup
  pickupItemsMod: 'UNCHANGED',          // UNCHANGED | RANDOM
  banBadRandomPickupItems: false,
  banIrregularAltFormes: false,

  // Byte 50 – elite four + catch rate
  eliteFourUniquePokemonNumber: 0,      // 0..6
  minimumCatchRateLevel: 0,            // 0..6 (stored as value, actual = value+1)
};

export const MISC_TWEAKS = [
  { bit: 0,  label: 'BW EXP Patch',               desc: 'All Pokémon give EXP when caught (Gen 5 style)' },
  { bit: 1,  label: 'Nerf X Accuracy',             desc: 'X Accuracy raises accuracy by 1 stage instead of guaranteeing hits' },
  { bit: 2,  label: 'Fix Crit Rate',               desc: 'Fix crit rate so high crit moves are not guaranteed crits (Gen 6 formula)' },
  { bit: 3,  label: 'Fastest Text',                desc: 'Set text speed to instant' },
  { bit: 4,  label: 'Running Shoes Indoors',       desc: 'Allow running indoors' },
  { bit: 5,  label: 'Randomize PC Potion',         desc: 'Randomize the Potion given in the PC at game start' },
  { bit: 6,  label: 'Allow Pikachu Evolution',     desc: 'Allow Pikachu to evolve into Raichu in Yellow' },
  { bit: 7,  label: 'National Dex at Start',       desc: 'Give the National Dex at the start of the game' },
  { bit: 8,  label: 'Update Type Effectiveness',   desc: 'Update type chart to Gen 6 standard (adds Fairy type, adjusts Ghost/Dark)' },
  { bit: 9,  label: 'Force Challenge Mode',        desc: 'Force set the game to Challenge Mode (B2W2)' },
  { bit: 10, label: 'Lowercase Pokémon Names',     desc: 'Change Pokémon names to lowercase' },
  { bit: 11, label: 'Randomize Catching Tutorial', desc: 'Randomize the Pokémon used in the catching tutorial' },
  { bit: 12, label: 'Ban Lucky Egg',               desc: 'Remove Lucky Eggs from wild Pokémon held items' },
  { bit: 13, label: 'No Free Lucky Egg',           desc: 'Remove the free Lucky Egg given by the professor' },
  { bit: 14, label: 'Ban Big Maniac Items',        desc: 'Remove Leftovers, Shell Bell, and Lucky Egg from Pickup' },
  { bit: 15, label: 'SOS Battles for All',         desc: 'Allow all wild Pokémon to call for SOS help (Gen 7)' },
  { bit: 16, label: 'Balance Static Levels',       desc: 'Balance static Pokémon levels to scale with story progression' },
  { bit: 17, label: 'Retain Alt Formes',           desc: 'Keep randomized alt formes in-game' },
  { bit: 18, label: 'Run Without Running Shoes',   desc: 'Allow running without needing Running Shoes' },
  { bit: 19, label: 'Faster HP & EXP Bars',       desc: 'Speed up HP and EXP bar animations' },
  { bit: 20, label: 'Fast Distortion World',       desc: 'Speed up the Distortion World (Platinum)' },
  { bit: 21, label: 'Update Rotom Forme Typing',   desc: 'Update Rotom formes to have their correct typings (Gen 5+)' },
  { bit: 22, label: 'Disable Low HP Music',        desc: 'Remove the annoying low HP beeping music' },
];

function encodeSettingsBytes(s) {
  const bytes = new Uint8Array(51);
  const view = new DataView(bytes.buffer);

  bytes[0] = bit(
    s.changeImpossibleEvolutions,
    s.updateMoves,
    s.updateMovesLegacy,
    s.randomizeTrainerNames,
    s.randomizeTrainerClassNames,
    s.makeEvolutionsEasier,
    s.removeTimeBasedEvolutions
  );

  bytes[1] = bit(
    s.baseStatsFollowEvolutions,
    s.baseStatisticsMod === 'RANDOM',
    s.baseStatisticsMod === 'SHUFFLE',
    s.baseStatisticsMod === 'UNCHANGED',
    s.standardizeEXPCurves,
    s.updateBaseStats,
    s.baseStatsFollowMegaEvolutions,
    s.assignEvoStatsRandomly
  );

  bytes[2] = bit(
    s.typesMod === 'RANDOM_FOLLOW_EVOLUTIONS',
    s.typesMod === 'COMPLETELY_RANDOM',
    s.typesMod === 'UNCHANGED',
    s.raceMode,
    s.blockBrokenMoves,
    s.limitPokemon,
    s.typesFollowMegaEvolutions,
    s.dualTypeOnly
  );

  bytes[3] = bit(
    s.abilitiesMod === 'UNCHANGED',
    s.abilitiesMod === 'RANDOMIZE',
    s.allowWonderGuard,
    s.abilitiesFollowEvolutions,
    s.banTrappingAbilities,
    s.banNegativeAbilities,
    s.banBadAbilities,
    s.abilitiesFollowMegaEvolutions
  );

  bytes[4] = bit(
    s.startersMod === 'CUSTOM',
    s.startersMod === 'COMPLETELY_RANDOM',
    s.startersMod === 'UNCHANGED',
    s.startersMod === 'RANDOM_WITH_TWO_EVOLUTIONS',
    s.randomizeStartersHeldItems,
    s.banBadRandomStarterHeldItems,
    s.allowStarterAltFormes
  );

  // Bytes 5-10: custom starters, 2 bytes each little-endian, value stored as (index - 1)
  const s1 = Math.max(0, (s.customStarter1 || 1) - 1);
  const s2 = Math.max(0, (s.customStarter2 || 1) - 1);
  const s3 = Math.max(0, (s.customStarter3 || 1) - 1);
  bytes[5]  = s1 & 0xFF; bytes[6]  = (s1 >> 8) & 0xFF;
  bytes[7]  = s2 & 0xFF; bytes[8]  = (s2 >> 8) & 0xFF;
  bytes[9]  = s3 & 0xFF; bytes[10] = (s3 >> 8) & 0xFF;

  const gmc = Math.min(3, Math.max(0, (s.guaranteedMoveCount || 2) - 2));
  bytes[11] = bit(
    s.movesetsMod === 'COMPLETELY_RANDOM',
    s.movesetsMod === 'RANDOM_PREFER_SAME_TYPE',
    s.movesetsMod === 'UNCHANGED',
    s.movesetsMod === 'METRONOME_ONLY',
    s.startWithGuaranteedMoves,
    s.reorderDamagingMoves,
    (gmc & 1) === 1,
    (gmc & 2) === 2
  );

  bytes[12] = (s.movesetsForceGoodDamaging ? 0x80 : 0) | (Math.min(127, s.movesetsGoodDamagingPercent || 0) & 0x7F);

  bytes[13] = bit(
    s.trainersMod === 'UNCHANGED',
    s.trainersMod === 'RANDOM',
    s.trainersMod === 'DISTRIBUTED',
    s.trainersMod === 'MAINPLAYTHROUGH',
    s.trainersMod === 'TYPE_THEMED',
    s.trainersMod === 'TYPE_THEMED_ELITE4_GYMS'
  );

  bytes[14] = (s.trainersForceFullyEvolved ? 0x80 : 0) | (Math.min(100, Math.max(0, s.trainersForceFullyEvolvedLevel || 30)) & 0x7F);

  bytes[15] = bit(
    s.wildPokemonRestrictionMod === 'CATCH_EM_ALL',
    s.wildPokemonRestrictionMod === 'AREA_MAPPING',
    s.wildPokemonRestrictionMod === 'NONE',
    s.wildPokemonRestrictionMod === 'TYPE_THEME_AREAS',
    s.wildPokemonMod === 'GLOBAL_MAPPING',
    s.wildPokemonMod === 'RANDOM',
    s.wildPokemonMod === 'UNCHANGED',
    s.useTimeBasedEncounters
  );

  bytes[16] = bit(
    s.useMinimumCatchRate,
    s.blockWildLegendaries,
    s.wildRestrictionSimilarStrength,
    s.randomizeWildPokemonHeldItems,
    s.banBadRandomWildPokemonHeldItems,
    false,
    false,
    s.balanceShakingGrass
  );

  bytes[17] = bit(
    s.staticPokemonMod === 'UNCHANGED',
    s.staticPokemonMod === 'RANDOM_MATCHING',
    s.staticPokemonMod === 'COMPLETELY_RANDOM',
    s.staticPokemonMod === 'SIMILAR_STRENGTH',
    s.limitMainGameLegendaries,
    s.limit600,
    s.allowStaticAltFormes,
    s.swapStaticMegaEvos
  );

  bytes[18] = bit(
    s.tmsHmsCompatibilityMod === 'COMPLETELY_RANDOM',
    s.tmsHmsCompatibilityMod === 'RANDOM_PREFER_TYPE',
    s.tmsHmsCompatibilityMod === 'UNCHANGED',
    s.tmsMod === 'RANDOM',
    s.tmsMod === 'UNCHANGED',
    s.tmLevelUpMoveSanity,
    s.keepFieldMoveTMs,
    s.tmsHmsCompatibilityMod === 'FULL'
  );

  bytes[19] = bit(s.fullHMCompat, s.tmsFollowEvolutions, s.tutorFollowEvolutions);

  bytes[20] = (s.tmsForceGoodDamaging ? 0x80 : 0) | (Math.min(127, s.tmsGoodDamagingPercent || 0) & 0x7F);

  bytes[21] = bit(
    s.moveTutorsCompatibilityMod === 'COMPLETELY_RANDOM',
    s.moveTutorsCompatibilityMod === 'RANDOM_PREFER_TYPE',
    s.moveTutorsCompatibilityMod === 'UNCHANGED',
    s.moveTutorMovesMod === 'RANDOM',
    s.moveTutorMovesMod === 'UNCHANGED',
    s.tutorLevelUpMoveSanity,
    s.keepFieldMoveTutors,
    s.moveTutorsCompatibilityMod === 'FULL'
  );

  bytes[22] = (s.tutorsForceGoodDamaging ? 0x80 : 0) | (Math.min(127, s.tutorsGoodDamagingPercent || 0) & 0x7F);

  bytes[23] = bit(
    s.inGameTradesMod === 'RANDOMIZE_GIVEN_AND_REQUESTED',
    s.inGameTradesMod === 'RANDOMIZE_GIVEN',
    s.randomizeInGameTradesItems,
    s.randomizeInGameTradesIVs,
    s.randomizeInGameTradesNicknames,
    s.randomizeInGameTradesOTs,
    s.inGameTradesMod === 'UNCHANGED'
  );

  bytes[24] = bit(
    s.fieldItemsMod === 'RANDOM',
    s.fieldItemsMod === 'SHUFFLE',
    s.fieldItemsMod === 'UNCHANGED',
    s.banBadRandomFieldItems,
    s.fieldItemsMod === 'RANDOM_EVEN'
  );

  bytes[25] = bit(
    s.randomizeMovePowers,
    s.randomizeMoveAccuracies,
    s.randomizeMovePPs,
    s.randomizeMoveTypes,
    s.randomizeMoveCategory,
    s.correctStaticMusic
  );

  bytes[26] = bit(
    s.evolutionsMod === 'UNCHANGED',
    s.evolutionsMod === 'RANDOM',
    s.evosSimilarStrength,
    s.evosSameTyping,
    s.evosMaxThreeStages,
    s.evosForceChange,
    s.evosAllowAltFormes,
    s.evolutionsMod === 'RANDOM_EVERY_LEVEL'
  );

  bytes[27] = bit(
    s.trainersUsePokemonOfSimilarStrength,
    s.rivalCarriesStarterThroughout,
    s.trainersMatchTypingDistribution,
    s.trainersBlockLegendaries,
    s.trainersBlockEarlyWonderGuard,
    s.swapTrainerMegaEvos,
    s.shinyChance,
    s.betterTrainerMovesets
  );

  view.setUint32(28, s.genRestrictions || 0, false);
  view.setUint32(32, s.miscTweaks || 0, false);

  bytes[36] = levelByte(s.trainersLevelModified, s.trainersLevelModifier);

  bytes[37] = bit(
    s.shopItemsMod === 'RANDOM',
    s.shopItemsMod === 'SHUFFLE',
    s.shopItemsMod === 'UNCHANGED',
    s.banBadRandomShopItems,
    s.banRegularShopItems,
    s.banOPShopItems,
    s.balanceShopPrices,
    s.guaranteeEvolutionItems
  );

  bytes[38] = levelByte(s.wildLevelsModified, s.wildLevelModifier);

  bytes[39] = bit(
    s.expCurveMod === 'LEGENDARIES',
    s.expCurveMod === 'STRONG_LEGENDARIES',
    s.expCurveMod === 'ALL',
    s.blockBrokenMovesetMoves,
    s.blockBrokenTMMoves,
    s.blockBrokenTutorMoves,
    s.allowTrainerAlternateFormes,
    s.allowWildAltFormes
  );

  const aboss = s.additionalBossTrainerPokemon || 0;
  const aimp  = s.additionalImportantTrainerPokemon || 0;
  bytes[40] = bit(
    s.doubleBattleMode,
    (aboss & 1) === 1, (aboss & 2) === 2, (aboss & 4) === 4,
    (aimp  & 1) === 1, (aimp  & 2) === 2, (aimp  & 4) === 4,
    s.weighDuplicateAbilitiesTogether
  );

  const areg = s.additionalRegularTrainerPokemon || 0;
  bytes[41] = bit(
    (areg & 1) === 1, (areg & 2) === 2, (areg & 4) === 4,
    s.auraMod === 'UNCHANGED',
    s.auraMod === 'RANDOM',
    s.auraMod === 'SAME_STRENGTH',
    s.evolutionMovesForAll,
    s.guaranteeXItems
  );

  bytes[42] = bit(
    s.totemPokemonMod === 'UNCHANGED',
    s.totemPokemonMod === 'RANDOM',
    s.totemPokemonMod === 'SIMILAR_STRENGTH',
    s.allyPokemonMod === 'UNCHANGED',
    s.allyPokemonMod === 'RANDOM',
    s.allyPokemonMod === 'SIMILAR_STRENGTH',
    s.randomizeTotemHeldItems,
    s.allowTotemAltFormes
  );

  bytes[43] = levelByte(s.totemLevelsModified, s.totemLevelModifier);
  bytes[44] = (s.updateBaseStatsToGeneration || 0) & 0xFF;
  bytes[45] = (s.updateMovesToGeneration || 0) & 0xFF;
  bytes[46] = (s.selectedEXPCurve || 0) & 0xFF;
  bytes[47] = levelByte(s.staticLevelModified, s.staticLevelModifier);

  bytes[48] = bit(
    s.randomizeHeldItemsForBossTrainers,
    s.randomizeHeldItemsForImportantTrainers,
    s.randomizeHeldItemsForRegularTrainers,
    s.consumableItemsOnlyForTrainers,
    s.sensibleItemsOnlyForTrainers,
    s.highestLevelOnlyGetsItems,
    s.ensureTwoAbilities
  );

  bytes[49] = bit(
    s.pickupItemsMod === 'RANDOM',
    s.pickupItemsMod === 'UNCHANGED',
    s.banBadRandomPickupItems,
    s.banIrregularAltFormes
  );

  bytes[50] = ((s.eliteFourUniquePokemonNumber || 0) & 0x07) |
              (((s.minimumCatchRateLevel || 0) & 0x07) << 3);

  return bytes;
}

export function buildSettingsFile(settings) {
  const data = encodeSettingsBytes(settings);
  const checksum = crc32(data);

  // Full binary: 51 bytes data + 1 byte name-length (0) + 4 bytes CRC32 + 4 bytes custom-names CRC (0)
  const payload = new Uint8Array(60);
  payload.set(data, 0);
  payload[51] = 0;
  payload[52] = (checksum >>> 24) & 0xFF;
  payload[53] = (checksum >>> 16) & 0xFF;
  payload[54] = (checksum >>>  8) & 0xFF;
  payload[55] =  checksum         & 0xFF;
  // bytes 56-59 = custom names checksum = 0

  const b64 = btoa(String.fromCharCode(...payload));
  const strBytes = new TextEncoder().encode(b64);

  // File format: [4-byte VERSION big-endian][4-byte string-length big-endian][UTF-8 base64 string]
  const out = new Uint8Array(8 + strBytes.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, VERSION, false);
  dv.setUint32(4, strBytes.length, false);
  out.set(strBytes, 8);
  return out;
}

export function buildSettingsFileFromString(base64String) {
  const strBytes = new TextEncoder().encode(base64String.trim());
  const out = new Uint8Array(8 + strBytes.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, VERSION, false);
  dv.setUint32(4, strBytes.length, false);
  out.set(strBytes, 8);
  return out;
}
