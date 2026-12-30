import {
  ArchiveIcon, BirdIcon, BoatIcon, BookOpenTextIcon, BuildingsIcon, CompassIcon, FilmSlateIcon, FlagIcon,
  GlobeHemisphereWestIcon, HourglassIcon, HouseIcon, LightbulbIcon, MapTrifoldIcon, MoonIcon, PlanetIcon,
  QuestionIcon, ScrollIcon, ShieldIcon, StarIcon, TrayIcon, UserCircleIcon, UsersThreeIcon, WrenchIcon, PaletteIcon,
} from "@phosphor-icons/react/dist/ssr";

/** Icons are stored as names, because an entry type's icon is data. */
export const icons = {
  archive: ArchiveIcon, bird: BirdIcon, boat: BoatIcon, book: BookOpenTextIcon, buildings: BuildingsIcon,
  compass: CompassIcon, film: FilmSlateIcon, flag: FlagIcon, globe: GlobeHemisphereWestIcon, hourglass: HourglassIcon,
  house: HouseIcon, lightbulb: LightbulbIcon, map: MapTrifoldIcon, moon: MoonIcon, palette: PaletteIcon,
  planet: PlanetIcon, scroll: ScrollIcon, shield: ShieldIcon, star: StarIcon, tray: TrayIcon, user: UserCircleIcon,
  users: UsersThreeIcon, wrench: WrenchIcon,
};
export type IconName = keyof typeof icons;

export function Icon({ name, className = "size-icon" }: { name: string; className?: string }) {
  const Glyph = icons[name as IconName] ?? QuestionIcon;
  return <Glyph aria-hidden className={className} />;
}
