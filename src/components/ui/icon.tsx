import * as P from "@phosphor-icons/react/dist/ssr";

/** Icons are stored as names, because an entry type's icon is data. */
export const icons = {
  archive: P.ArchiveIcon, anchor: P.AnchorIcon, bird: P.BirdIcon, blueprint: P.BlueprintIcon, boat: P.BoatIcon, book: P.BookOpenTextIcon, books: P.BooksIcon, buildings: P.BuildingsIcon,
  camera: P.CameraIcon, chat: P.ChatCircleTextIcon, clock: P.ClockCounterClockwiseIcon, coins: P.CoinsIcon, compass: P.CompassIcon, crown: P.CrownIcon, cube: P.CubeIcon, eye: P.EyeIcon,
  feather: P.FeatherIcon, film: P.FilmSlateIcon, flag: P.FlagIcon, flame: P.FlameIcon, gamepad: P.GameControllerIcon, gate: P.CircleDashedIcon, gear: P.GearSixIcon, globe: P.GlobeHemisphereWestIcon,
  graph: P.GraphIcon, handshake: P.HandshakeIcon, heart: P.HeartIcon, hourglass: P.HourglassIcon, house: P.HouseIcon, image: P.ImageIcon, infinity: P.InfinityIcon, key: P.KeyIcon,
  leaf: P.LeafIcon, lightbulb: P.LightbulbIcon, lightning: P.LightningIcon, link: P.LinkIcon, map: P.MapTrifoldIcon, mask: P.MaskHappyIcon, microphone: P.MicrophoneIcon, moon: P.MoonIcon, mountains: P.MountainsIcon,
  music: P.MusicNotesIcon, note: P.NotePencilIcon, palette: P.PaletteIcon, path: P.PathIcon, planet: P.PlanetIcon, plus: P.PlusIcon, puzzle: P.PuzzlePieceIcon, question: P.QuestionIcon, quotes: P.QuotesIcon,
  rocket: P.RocketLaunchIcon, scales: P.ScalesIcon, scroll: P.ScrollIcon, search: P.MagnifyingGlassIcon, shield: P.ShieldIcon, skull: P.SkullIcon, sparkle: P.SparkleIcon, stack: P.StackIcon, star: P.StarIcon, strategy: P.StrategyIcon, sun: P.SunIcon,
  sword: P.SwordIcon, swap: P.ArrowsLeftRightIcon, tag: P.TagIcon, translate: P.TranslateIcon, trash: P.TrashIcon, tray: P.TrayIcon, tree: P.TreeIcon, user: P.UserCircleIcon, users: P.UsersThreeIcon, video: P.VideoIcon, waves: P.WavesIcon, wrench: P.WrenchIcon,
};
export type IconName = keyof typeof icons;
/** Offered when choosing an icon for a type or a page. */
export const pickable = (Object.keys(icons) as IconName[]).filter((n) => !["plus", "search", "link", "swap", "trash", "graph"].includes(n));

export function Icon({ name, className = "size-icon" }: { name: string; className?: string }) {
  const Glyph = icons[name as IconName] ?? P.QuestionIcon;
  return <Glyph aria-hidden className={className} />;
}
