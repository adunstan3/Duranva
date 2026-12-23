import type { Category, SymbolItem } from './drawing'

/** Tabler Icons, used under the MIT licence. Only the ones named here are bundled. */
const files = import.meta.glob<string>(
  '../../../../node_modules/@tabler/icons/icons/outline/{antenna,broadcast,satellite,router,server,device-laptop,device-desktop,device-mobile,battery-3,wifi,cloud,car,car-suv,truck,bus,tank,motorbike,plane,helicopter,drone,rocket,ship,submarine,sailboat,speedboat,firetruck,user,users,users-group,mountain,trees,tree,volcano,cactus,sun,moon,cloud-rain,cloud-storm,snowflake,wind,building,building-factory-2,building-airport,building-bridge-2,building-hospital,building-fortress,building-warehouse,building-lighthouse,building-wind-turbine,home,tent,road,fence,tower,map-pin,map-2,flag,target,crosshair,bomb,flame,bolt,shield,lock,key,eye,camera,alert-triangle,ban,star,clock,compass,anchor,barrel,world}.svg',
  { query: '?raw', import: 'default', eager: true }
)

type Entry = readonly [file: string, name: string, keywords?: string]

const entries: Partial<Record<Category, readonly Entry[]>> = {
  'Radio and radar': [
    ['antenna', 'Aerial', 'antenna tv'],
    ['broadcast', 'Broadcast', 'transmit signal'],
    ['satellite', 'Satellite', 'space orbit'],
    ['router', 'Router', 'network'],
    ['server', 'Server', 'computer rack'],
    ['device-laptop', 'Laptop', 'computer'],
    ['device-desktop', 'Workstation', 'computer screen'],
    ['device-mobile', 'Mobile phone', 'cell handset'],
    ['battery-3', 'Battery', 'power'],
    ['wifi', 'Wi-Fi', 'wireless signal'],
    ['cloud', 'Cloud', 'network weather']
  ],
  'Vehicles and aircraft': [
    ['car', 'Car', 'vehicle'],
    ['car-suv', 'SUV', 'car vehicle 4x4'],
    ['truck', 'Truck', 'lorry vehicle'],
    ['bus', 'Bus', 'vehicle'],
    ['tank', 'Tank', 'armour vehicle'],
    ['motorbike', 'Motorbike', 'motorcycle vehicle'],
    ['firetruck', 'Fire engine', 'emergency vehicle'],
    ['plane', 'Airliner', 'plane aircraft'],
    ['helicopter', 'Helicopter', 'aircraft rotary'],
    ['drone', 'Quadcopter', 'drone uav aircraft'],
    ['rocket', 'Rocket', 'space launch'],
    ['ship', 'Ship', 'boat vessel'],
    ['speedboat', 'Speedboat', 'boat vessel'],
    ['sailboat', 'Sailing boat', 'vessel'],
    ['submarine', 'Submarine', 'vessel navy']
  ],
  People: [
    ['user', 'Person', 'user'],
    ['users', 'Two people', 'team users'],
    ['users-group', 'Group of people', 'team crowd']
  ],
  Terrain: [
    ['mountain', 'Peak', 'mountain'],
    ['trees', 'Trees', 'forest woods'],
    ['tree', 'Tree', 'forest'],
    ['volcano', 'Volcano', 'mountain'],
    ['cactus', 'Cactus', 'desert'],
    ['road', 'Road', 'route'],
    ['sun', 'Sun', 'weather day'],
    ['moon', 'Moon', 'night'],
    ['cloud-rain', 'Rain', 'weather'],
    ['cloud-storm', 'Storm', 'weather lightning'],
    ['snowflake', 'Snow', 'weather cold'],
    ['wind', 'Wind', 'weather']
  ],
  Buildings: [
    ['building', 'Office building', 'tower city'],
    ['home', 'House', 'home'],
    ['tent', 'Tent', 'camp'],
    ['building-factory-2', 'Factory', 'industry'],
    ['building-warehouse', 'Warehouse', 'storage depot'],
    ['building-hospital', 'Hospital', 'medical'],
    ['building-airport', 'Airport', 'control tower airfield'],
    ['building-fortress', 'Fortress', 'base stronghold'],
    ['building-lighthouse', 'Lighthouse', 'coast'],
    ['building-wind-turbine', 'Wind turbine', 'power'],
    ['building-bridge-2', 'Bridge', 'crossing'],
    ['tower', 'Watchtower', 'guard lookout'],
    ['fence', 'Fence', 'barrier perimeter']
  ],
  General: [
    ['map-pin', 'Map pin', 'location place marker'],
    ['map-2', 'Map', 'location'],
    ['flag', 'Flag', 'marker objective'],
    ['target', 'Target', 'objective aim'],
    ['crosshair', 'Crosshair', 'target aim'],
    ['compass', 'Compass', 'direction north'],
    ['world', 'Globe', 'earth world'],
    ['bomb', 'Bomb', 'explosive weapon'],
    ['barrel', 'Barrel', 'fuel oil'],
    ['flame', 'Fire', 'flame heat'],
    ['bolt', 'Lightning', 'power electricity'],
    ['shield', 'Shield', 'defence protect'],
    ['lock', 'Padlock', 'secure encrypted'],
    ['key', 'Key', 'access crypto'],
    ['eye', 'Eye', 'observe watch'],
    ['camera', 'Camera', 'sensor photo'],
    ['alert-triangle', 'Warning', 'alert danger'],
    ['ban', 'No entry', 'forbidden denied'],
    ['star', 'Star', 'favorite'],
    ['clock', 'Clock', 'time'],
    ['anchor', 'Anchor', 'port navy']
  ]
}

const contents = new Map(Object.entries(files).map(([path, svg]) => [path.split('/').at(-1)!.replace('.svg', ''), svg]))

// Drawn again, because the original has a spare wheel that floats behind the car.
contents.set(
  'car-suv',
  '<path d="M5 17a2 2 0 1 0 4 0a2 2 0 0 0 -4 0" /><path d="M15 17a2 2 0 1 0 4 0a2 2 0 0 0 -4 0" />' +
    '<path d="M5 17h-2v-10a2 2 0 0 1 2 -2h8.3a2 2 0 0 1 1.7 .95l2 3.05h2a2 2 0 0 1 2 2v6h-2" /><path d="M9 17h6" />' +
    '<path d="M3 9h14" /><path d="M7 5v4" /><path d="M12 5v4" />'
)

/** Keeps the drawing inside the file, without its wrapper and blank background. */
function artOf(file: string): string {
  const svg = contents.get(file) ?? ''
  return svg
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<path stroke="none"[^>]*\/>/g, '')
    .trim()
}

export const iconItems: SymbolItem[] = Object.entries(entries).flatMap(([category, list]) =>
  list.map(([file, name, keywords]) => ({
    id: `icon/${file}`,
    name,
    category: category as Category,
    keywords,
    size: 24,
    art: artOf(file)
  }))
)
