import type { Point } from '../../../src/renderer/src/scene/model'
import { bars, blocks, board, classified, coverage, exercise, floor, flow, guide, ideas, messages, network, pattern, photo, plan, profile, rack, risks, screen, slides, spectrum, table, tree, type Make } from './kinds'

/** Someone's first name in small letters, as in the list of made-up people. */
type Who = 'alice' | 'bob' | 'carol' | 'dave' | 'erin' | 'frank'
type Role = 'viewer' | 'editor' | 'owner'

export interface Sample {
  readonly name: string
  /** Who made it. */
  readonly by: Who
  readonly make: Make
  /** Who else can open it, besides the people of its folder. */
  readonly with?: Partial<Record<Who, Role>>
  /** What was said about it. Names after @ are called. */
  readonly comments?: readonly (readonly [Who, string])[]
}

export interface SampleFolder {
  readonly name: string
  readonly owner: Who
  readonly members: Partial<Record<Who, Role>>
  readonly drawings: readonly Sample[]
  /** These have the same owner and members. */
  readonly folders?: readonly Pick<SampleFolder, 'name' | 'drawings'>[]
}

const points = (...all: readonly (readonly [number, number])[]): Point[] => all.map(([x, y]) => ({ x, y }))
const unit = (side: 'F' | 'H' | 'N' | 'U', code: string, size = '--') => `military/S${side}GP${code.padEnd(6, '-')}${size}---`

/** Everything here is made up: the places, customers, measurements and dates. */
export const folders: readonly SampleFolder[] = [
  {
    name: 'Harbor Watch',
    owner: 'alice',
    members: { bob: 'editor', carol: 'editor', frank: 'editor' },
    drawings: [
      { name: 'Harbor Watch - System overview', by: 'alice', make: blocks('Harbor Watch system overview', [['North radar', 'South radar', 'Camera mast'], ['Track server', 'Video server'], ['Harbor office', 'Operator console', 'Archive']], [['North radar', 'Track server', 'Tracks'], ['South radar', 'Track server', 'Tracks'], ['Camera mast', 'Video server', 'Video'], ['Track server', 'Operator console'], ['Track server', 'Harbor office'], ['Video server', 'Operator console'], ['Video server', 'Archive']]), comments: [['frank', '@bob Can the harbor office see the cameras as well?'], ['bob', 'Not yet. It would need a faster link to the office.']] },
      { name: 'Harbor Watch - Radar coverage', by: 'bob', make: coverage('Harbor radar coverage', [{ name: 'North radar', at: [300, 240], range: 260, kind: 'rings' }, { name: 'South radar', at: [820, 480], range: 230, kind: 'rings' }, { name: 'Channel radar', at: [610, 180], range: 210, kind: 'beam', towards: 135, symbol: 'radio/tracking-radar' }], [['coast', 120, 640, 'West shore'], ['lake', 700, 640, 'Marina'], ['cliff', 1080, 160]], [['North radar', 'South radar', 'radio', 'Backup link']]), comments: [['carol', 'There is a gap behind the crane on the east side. @alice can we move the south radar 40 m?']] },
      { name: 'Harbor Watch - Radio links', by: 'bob', make: network('Harbor radio links', [['North mast', 'radio/base-station', 0, 0], ['South mast', 'radio/base-station', 4, 0], ['Repeater', 'radio/repeater', 2, 0], ['Patrol boat', 'icon/speedboat', 1, 2], ['Pilot boat', 'icon/ship', 3, 2], ['Office', 'icon/building', 2, 3]], [['North mast', 'Repeater', 'radio', '162 MHz'], ['Repeater', 'South mast', 'radio', '162 MHz'], ['Repeater', 'Office', 'wired', 'Fiber'], ['Patrol boat', 'North mast', 'radio'], ['Pilot boat', 'South mast', 'radio']]) },
      { name: 'Harbor Watch - Alarm steps', by: 'alice', make: flow('What happens when a boat enters the closed area', ['Boat enters the area', 'Radar starts a track', 'On the list?|Point a camera at it', 'Mark as known', 'Close the alarm']) },
      { name: 'Harbor Watch - Risks', by: 'frank', make: classified('CUI', risks('Risks for the harbor project', [['Late mast delivery', 3, 4], ['Storm during installation', 4, 3], ['Permit takes longer', 2, 5], ['Reflections from cranes', 4, 4], ['Salt damages connectors', 3, 2]])) },
      { name: 'Harbor Watch - Customer update', by: 'frank', make: slides([{ title: 'Harbor Watch', points: ['Update for the harbor office', 'Week 4 of 7'], symbol: 'icon/ship' }, { title: 'Where we are', points: ['Both masts are up', 'The north radar is running', 'The south radar arrives on Tuesday'], symbol: 'radio/search-radar' }, { title: 'What we need from you', points: ['Access to the pier next week', 'A list of the boats that may enter', 'Two operators for the training'], symbol: 'icon/users' }]) }
    ],
    folders: [
      {
        name: 'Installation',
        drawings: [
          { name: 'Harbor Watch - Mast height check', by: 'carol', make: profile('Can the two masts see each other?', [12, 14, 20, 34, 41, 30, 18, 15, 22, 16, 10], ['North mast', 45], ['South mast', 42], '6.2 km') },
          { name: 'Harbor Watch - Installation plan', by: 'frank', make: plan('Installation plan', ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5', 'Week 6', 'Week 7'], [['Pour foundations', 0, 2, 'Carol'], ['Raise masts', 2, 1, 'Carol'], ['Pull cables', 2, 2, 'Dave'], ['Mount radars', 3, 2, 'Bob'], ['Set up servers', 3, 2, 'Erin'], ['Test at sea', 5, 1, 'Dave'], ['Train operators', 6, 1, 'Alice']], [['Masts up', 3], ['Handover', 7]]) },
          { name: 'Harbor Watch - Equipment cabinet', by: 'alice', with: { erin: 'editor' }, make: rack('Equipment cabinet, north mast', [['Patch panel', 1], ['Network switch', 1], ['Radar processor', 4], ['Track server', 2], ['Video server', 2], ['Spare', 2], ['Battery backup', 4]], ['Leave the door clear by 90 cm.', 'The battery backup lasts 40 minutes.', 'Label both ends of every cable.', 'Spare space is for a second video server.']) },
          { name: 'Harbor Watch - Pier from the air', by: 'carol', make: photo('Where the cables go on the pier', 3, [['North mast', 210, 180], ['Cable trench', 480, 330], ['Office', 740, 260]]) }
        ]
      }
    ]
  },
  {
    name: 'Classification Examples',
    owner: 'alice',
    members: { bob: 'editor', carol: 'editor', dave: 'viewer', erin: 'editor', frank: 'editor' },
    drawings: [
      {
        name: 'Example - Secret briefing with lower pages', by: 'alice',
        make: classified('SECRET', slides([
          { title: 'Made-up briefing', points: ['Nothing in here is real or classified', 'It shows how a secret drawing can have pages with a lower classification'], symbol: 'icon/lock' },
          { title: 'The place', points: ['An invented island', 'Everyone may know where it is'], symbol: 'icon/map-2' },
          { title: 'The equipment', points: ['Two invented radars', 'Only for people who work on it'], symbol: 'radio/search-radar' },
          { title: 'The plan', points: ['An invented date', 'This page is as high as the drawing'], symbol: 'icon/clock' }
        ]), { 'Made-up briefing': 'UNCLASSIFIED', 'The place': 'UNCLASSIFIED', 'The equipment': 'CUI', 'The plan': 'SECRET' }),
        comments: [['bob', 'Can the first page go on the website?'], ['alice', '@bob Yes, export that page alone. It has its own classification.']]
      },
      {
        name: 'Example - Work board with four classifications', by: 'erin',
        make: classified('SECRET//REL TO USA, FVEY', board('Made-up work board, nothing here is really classified', { 'For everyone': ['Order new chairs', 'Repair the gate'], 'For the project': ['Number of spare parts', 'Names of the suppliers'], 'For a few': ['Invented range of the radar'], 'For partners': ['Invented meeting with partners', 'Invented list of guests'] }),
          { 'For everyone': 'UNCLASSIFIED', 'For the project': 'CUI', 'For a few': 'SECRET', 'For partners': 'SECRET//REL TO USA, FVEY' })
      },
      { name: 'Example - Secret coverage', by: 'bob', make: classified('SECRET', coverage('Made-up coverage of an invented island', [{ name: 'Radar one', at: [320, 280], range: 260, kind: 'rings' }, { name: 'Radar two', at: [820, 460], range: 220, kind: 'rings' }], [['mountains', 560, 120, 'Invented hills']])) },
      { name: 'Example - CUI parts list', by: 'carol', make: classified('CUI', table('Made-up parts list', [['Part', 'Number', 'Supplier'], ['Radar', '2', 'Invented Inc.'], ['Mast', '2', 'Example Ltd.'], ['Cable', '400 m', 'Sample Co.']], 'Nothing here is real. The drawing shows what CUI looks like.')) },
      { name: 'Example - Unclassified overview', by: 'frank', make: blocks('Unclassified, for everyone', [['Radar'], ['Tracks'], ['Screen']], [['Radar', 'Tracks'], ['Tracks', 'Screen']]) }
    ]
  },
  {
    name: 'Skylark Drone Link',
    owner: 'bob',
    members: { alice: 'editor', erin: 'editor', dave: 'editor' },
    drawings: [
      { name: 'Skylark - Link overview', by: 'bob', make: network('How the drone stays in touch', [['Drone', 'icon/drone', 2, 0], ['Tracking antenna', 'antenna/parabolic-dish', 1, 1], ['Backup antenna', 'antenna/patch', 3, 1], ['Ground station', 'radio/satellite-terminal', 1, 2], ['Pilot', 'icon/user', 0, 3], ['Laptop', 'icon/device-laptop', 2, 3]], [['Drone', 'Tracking antenna', 'radio', '5.8 GHz'], ['Drone', 'Backup antenna', 'radio', '900 MHz'], ['Tracking antenna', 'Ground station', 'wired'], ['Backup antenna', 'Ground station', 'wired'], ['Ground station', 'Laptop', 'wired'], ['Pilot', 'Ground station', 'radio']]), comments: [['erin', '@bob The software switches to 900 MHz after two seconds without a signal. Is that fast enough?'], ['bob', 'Yes, as long as it keeps the last heading.']] },
      { name: 'Skylark - Radio block diagram', by: 'bob', make: classified('CUI', blocks('Radio in the drone', [['Camera', 'Autopilot'], ['Encoder', 'Modem', 'Flight log'], ['Amplifier', 'Filter', 'Antenna']], [['Camera', 'Encoder', 'Video'], ['Encoder', 'Modem'], ['Autopilot', 'Modem', 'Position'], ['Autopilot', 'Flight log'], ['Modem', 'Amplifier'], ['Amplifier', 'Filter'], ['Filter', 'Antenna']])) },
      { name: 'Skylark - Losing the link', by: 'erin', make: flow('What the drone does without a signal', ['Signal lost', 'Wait two seconds', 'Signal back?|Switch to 900 MHz', 'Go on with the flight', 'Write it in the log']) },
      { name: 'Skylark - Start-up messages', by: 'erin', make: messages('Starting up', ['Pilot app', 'Ground station', 'Drone'], [[0, 1, 'Connect'], [1, 0, 'Ready'], [1, 2, 'Hello'], [2, 1, 'Position and battery'], [1, 0, 'Drone found'], [0, 1, 'Start motors'], [1, 2, 'Start motors'], [2, 1, 'Motors running']]) },
      { name: 'Skylark - Pilot screen', by: 'erin', make: screen('Skylark Pilot', ['Fly', 'Map', 'Camera', 'Log', 'Settings'], ['Live video', 'Map with route', 'Signal strength', 'Battery and speed'], 'Return home'), comments: [['dave', 'With gloves on, the Return home button is too small.'], ['erin', 'Good point. I will double it. @dave can you try it on Friday?']] },
      { name: 'Skylark - Range test results', by: 'dave', make: bars('Signal at each distance', 'dB above the noise', [['1 km', 38], ['2 km', 31], ['4 km', 24], ['6 km', 18], ['8 km', 13], ['10 km', 8]]) },
      { name: 'Skylark - Test flight area', by: 'dave', make: coverage('Test flight area', [{ name: 'Ground station', at: [240, 420], range: 330, kind: 'beam', towards: 80, symbol: 'radio/satellite-terminal' }, { name: 'Backup', at: [240, 600], range: 180, symbol: 'antenna/patch' }, { name: 'Landing spot', at: [900, 300], range: 70, symbol: 'icon/flag' }], [['forest', 600, 120], ['hill', 1060, 560], ['river', 560, 640], ['forest', 1080, 130]]) },
      { name: 'Skylark - Antenna on the ground', by: 'bob', make: pattern('Pattern of the tracking antenna', 'antenna/parabolic-dish', [[0, 1, 16], [35, 0.22, 14], [325, 0.22, 14], [180, 0.12, 30]], ['Gain: 24 dBi', 'Beam: 9 degrees wide', 'Side lobes: 13 dB lower', 'Turns with the drone']) },
      { name: 'Skylark - Work board', by: 'erin', make: board('Skylark work board', { 'To do': ['Bigger Return home button', 'Shorter log files', 'Try the new antenna mount'], 'Doing': ['Switch to 900 MHz sooner', 'Map without internet'], 'Review': ['Battery warning at 25%'], 'Done': ['Record video on the laptop', 'Show wind speed', 'New start-up sounds'] }) },
      { name: 'Skylark - Before each flight', by: 'dave', make: guide('Before each flight', 'Go through these steps with two people. One reads them out, and the other checks.', ['Look at the propellers for cracks.', 'Check that both batteries are full.', 'Point the tracking antenna at the drone.', 'Wait until at least eight satellites are found.', 'Test the Return home button.', 'Tell everyone nearby that you are starting.', 'Write down the time.'], ['icon/drone', 'icon/battery-3', 'antenna/parabolic-dish']) }
    ]
  },
  {
    name: 'Mesa Relay',
    owner: 'dave',
    members: { bob: 'editor', carol: 'editor', frank: 'viewer' },
    drawings: [
      { name: 'Mesa Relay - Site layout', by: 'dave', make: floor('Relay site on the mesa', [['Equipment shelter', 0, 0, 5, 4], ['Generator', 6, 0, 3, 3], ['Mast', 0, 5, 4, 4], ['Parking', 5, 5, 6, 4]], [['radio/repeater', 1.2, 2.2, 'Repeater'], ['icon/battery-3', 3.4, 2.2, 'Batteries'], ['radio/generator', 7.5, 1.7], ['icon/tower', 2, 7, 'Mast 30 m'], ['icon/truck', 8, 7]]) },
      { name: 'Mesa Relay - Coverage of the valley', by: 'bob', make: coverage('Coverage of the valley', [{ name: 'Mesa relay', at: [560, 360], range: 340, symbol: 'radio/repeater' }, { name: 'Canyon fill-in', at: [980, 600], range: 150, symbol: 'antenna/sector', kind: 'beam', towards: 300 }], [['mountains', 160, 160, 'West ridge'], ['desert', 300, 660], ['cliff', 1060, 380], ['mountains', 960, 120]], [['Mesa relay', 'Canyon fill-in', 'radio']]) },
      { name: 'Mesa Relay - Path to town', by: 'bob', make: profile('Path from the mesa to town', [180, 170, 120, 90, 140, 175, 110, 60, 45, 40], ['Mesa relay', 30], ['Town hall', 20], '24 km'), comments: [['dave', 'The ridge at 13 km has trees that are not in the map. Add 8 m to be safe.']] },
      { name: 'Mesa Relay - Power for three days', by: 'carol', make: classified('CUI', blocks('Power without the grid', [['Solar panels', 'Generator'], ['Charger', 'Batteries'], ['Repeater', 'Heater', 'Alarm']], [['Solar panels', 'Charger', 'By day'], ['Generator', 'Charger', 'Backup'], ['Charger', 'Batteries'], ['Batteries', 'Repeater'], ['Batteries', 'Heater'], ['Batteries', 'Alarm']])) },
      { name: 'Mesa Relay - Batteries', by: 'carol', make: table('How long the batteries last', [['Load', 'Watts', 'Hours a day', 'Wh a day'], ['Repeater', '45', '24', '1080'], ['Heater', '120', '3', '360'], ['Alarm', '4', '24', '96'], ['Lights', '18', '1', '18'], ['Total', '', '', '1554']], 'Four batteries of 1200 Wh last just over three days without sun.') },
      { name: 'Mesa Relay - Cabinet', by: 'dave', make: rack('Cabinet in the shelter', [['Duplexer', 2], ['Repeater', 3], ['Spare repeater', 3], ['Router', 1], ['Spare', 3], ['Power supply', 2]], ['Both repeaters use the same antenna.', 'Switch over by hand until the new relay arrives.', 'Check the fan filter twice a year.']) },
      { name: 'Mesa Relay - Trip to the site', by: 'dave', make: guide('Trip to the mesa', 'The road is only open from May to October. Always go with two cars.', ['Tell Frank when you leave and when you expect to be back.', 'Take four liters of water for each person.', 'Pick up the gate key at the ranch.', 'Drive slowly after the second bridge.', 'Switch off the alarm within a minute.', 'Write in the log book what you did.'], ['icon/car-suv', 'icon/key', 'icon/sun']) },
      { name: 'Mesa Relay - Finding a fault', by: 'bob', make: flow('No signal from the relay', ['Someone calls: no signal', 'Alarm answers?|Drive to the site', 'Look at the power', 'Power is fine?|Start the generator', 'Restart the repeater', 'Signal is back']) },
      { name: 'Mesa Relay - Site from the air', by: 'carol', make: photo('Where to put the solar panels', 8, [['Best place', 340, 220], ['In the shade after 3 pm', 620, 380], ['Keep the road free', 800, 300]]) }
    ]
  },
  {
    name: 'Antenna Test Range',
    owner: 'carol',
    members: { bob: 'editor', alice: 'viewer', erin: 'editor' },
    drawings: [
      { name: 'Test Range - Floor plan', by: 'carol', make: floor('Antenna test hall', [['Quiet room', 0, 0, 9, 6], ['Control room', 9, 0, 5, 3], ['Workshop', 9, 3, 5, 3], ['Storage', 0, 6, 5, 3], ['Meeting room', 5, 6, 9, 3]], [['antenna/horn', 1.4, 3, 'Source'], ['antenna/yagi', 7, 3, 'Under test'], ['icon/device-desktop', 11, 1.8], ['radio/spectrum-analyser', 13, 1.8], ['icon/users-group', 9.5, 7.8]]) },
      { name: 'Test Range - How we measure', by: 'carol', make: blocks('Measuring an antenna', [['Signal generator', 'Turntable', 'Computer'], ['Source antenna', 'Antenna under test', 'Receiver']], [['Signal generator', 'Source antenna'], ['Source antenna', 'Antenna under test', '8 m'], ['Turntable', 'Antenna under test', 'Turns'], ['Antenna under test', 'Receiver'], ['Receiver', 'Computer', 'Readings'], ['Computer', 'Turntable', 'Angle']]) },
      { name: 'Test Range - Yagi, 5 elements', by: 'bob', make: pattern('Yagi with 5 elements', 'antenna/yagi', [[0, 1, 48], [180, 0.2, 40], [90, 0.1, 25], [270, 0.1, 25]], ['Gain: 9.8 dBi', 'Beam: 52 degrees wide', 'Front to back: 14 dB', 'Measured at 433 MHz']) },
      { name: 'Test Range - Dipole', by: 'bob', make: pattern('Half-wave dipole', 'antenna/dipole', [[90, 1, 88], [270, 1, 88]], ['Gain: 2.1 dBi', 'Beam: 78 degrees wide', 'Nothing off the ends', 'Our reference antenna']) },
      { name: 'Test Range - Phased array', by: 'bob', make: pattern('Array of 16 patches, steered to 30°', 'antenna/phased-array', [[30, 1, 20], [350, 0.28, 16], [70, 0.24, 16], [310, 0.14, 18]], ['Gain: 17.5 dBi', 'Beam: 14 degrees wide', 'Steered without moving parts', 'Measured at 5.8 GHz']), comments: [['carol', '@bob The lobe at 350° is higher than in the last run. Did the cable move?']] },
      { name: 'Test Range - Gain compared', by: 'carol', make: bars('Gain of the antennas we tested', 'dBi', [['Whip', 1.8], ['Dipole', 2.1], ['Patch', 7.2], ['Yagi', 9.8], ['Helix', 12.4], ['Array', 17.5], ['Dish', 24]]) },
      { name: 'Test Range - Bookings', by: 'carol', make: plan('Who uses the quiet room', ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], [['Yagi for the relay', 0, 2, 'Bob'], ['Phased array', 2, 2, 'Bob'], ['Drone antennas', 3, 2, 'Erin'], ['Calibration', 4, 1, 'Carol']]) },
      { name: 'Test Range - Test results', by: 'erin', make: table('Results of this month', [['Antenna', 'Frequency', 'Wanted', 'Measured', 'Result'], ['Yagi', '433 MHz', '9.5 dBi', '9.8 dBi', 'Pass'], ['Patch', '5.8 GHz', '7.0 dBi', '7.2 dBi', 'Pass'], ['Whip', '162 MHz', '2.0 dBi', '1.8 dBi', 'Fail'], ['Array', '5.8 GHz', '17.0 dBi', '17.5 dBi', 'Pass'], ['Helix', '1.6 GHz', '12.0 dBi', '12.4 dBi', 'Pass']], 'The whip is measured again with a larger ground plane.') },
      { name: 'Test Range - Safety', by: 'carol', make: guide('Before you switch on the transmitter', 'These rules are for everyone, also for visitors.', ['Check that nobody is in the quiet room.', 'Close the door until the light turns red.', 'Start with the lowest power.', 'Never look into a horn antenna.', 'Switch off before you open the door.'], ['icon/alert-triangle', 'antenna/horn']) }
    ]
  },
  {
    name: 'Field Radio Kit',
    owner: 'erin',
    members: { carol: 'editor', dave: 'editor', bob: 'viewer' },
    drawings: [
      { name: 'Field Kit - What is in the case', by: 'carol', make: tree('What is in the case', ['Field kit', 'Radio:Field kit', 'Power:Field kit', 'Antennas:Field kit', 'Handset:Radio', 'Cable set:Radio', 'Battery:Power', 'Folding panel:Power', 'Whip:Antennas', 'Wire antenna:Antennas']) },
      { name: 'Field Kit - Parts list', by: 'carol', make: table('Parts list', [['Part', 'Number', 'Each', 'Weight'], ['Radio', '1', '$1,450', '2.1 kg'], ['Battery', '2', '$180', '1.4 kg'], ['Folding panel', '1', '$220', '1.1 kg'], ['Whip antenna', '1', '$35', '0.2 kg'], ['Wire antenna', '1', '$60', '0.6 kg'], ['Case', '1', '$140', '3.0 kg']], 'The whole kit has to stay under 11 kg, so that one person can carry it.'), comments: [['dave', 'Can the case be lighter? It is a third of the weight.'], ['carol', 'I have asked for a sample in plastic.']] },
      { name: 'Field Kit - Screen of the radio', by: 'erin', make: screen('Field radio', ['Talk', 'Channels', 'Messages', 'Battery'], ['Channel 4', 'Signal', 'Last messages', 'Nearby radios'], 'Call') },
      { name: 'Field Kit - Quick start', by: 'dave', make: guide('Quick start', 'You can be on the air in five minutes.', ['Open the case on dry ground.', 'Screw the whip antenna onto the radio.', 'Connect the battery. The light turns green.', 'Choose the channel on your card.', 'Hold the button, wait a second and talk.', 'Let go of the button to listen.'], ['radio/manpack-radio', 'antenna/whip', 'icon/battery-3']) },
      { name: 'Field Kit - Ideas from users', by: 'dave', make: ideas('What would make the field kit better?', { 'Carrying it': ['Straps like a backpack', 'Handles on both sides', 'Wheels do not work in sand'], 'Using it': ['Buttons that work with gloves', 'Dim the screen at night', 'Say the channel out loud'], 'Power': ['Charge from a car', 'Show hours left, not percent', 'Swap a battery without switching off'], 'Antennas': ['Color the wire antenna', 'A bag for the pegs', 'Mark the lengths on the wire'] }), comments: [['erin', 'Hours left instead of percent is easy. I will put it in the next version.']] },
      { name: 'Field Kit - Work board', by: 'erin', make: board('Field kit work board', { 'Ideas': ['Charge from a car', 'Backpack straps', 'Night mode'], 'This month': ['Show hours left', 'Lighter case'], 'Testing': ['New handset cable', 'Rain test'], 'Shipped': ['Louder speaker', 'Green power light'] }) },
      { name: 'Field Kit - How long it lasts', by: 'erin', make: bars('Hours on one battery', 'Hours', [['Listening', 38], ['Some talking', 22], ['Much talking', 11], ['Messages', 30], ['Cold, -10 °C', 9]], ['We promised 10', 10]) },
      { name: 'Field Kit - Wire antenna in a tree', by: 'dave', make: network('Hanging up the wire antenna', [['Tree', 'icon/tree', 0, 0], ['Insulator', 'antenna/dipole', 2, 0], ['Pole', 'icon/tower', 4, 0], ['Radio', 'radio/manpack-radio', 2, 2], ['Operator', 'person/radio-operator', 3, 2]], [['Tree', 'Insulator', 'plain', 'Rope'], ['Insulator', 'Pole', 'plain', 'Rope'], ['Insulator', 'Radio', 'wired', 'Coax'], ['Radio', 'Operator', 'wired']]) },
      { name: 'Field Kit - Risks', by: 'erin', make: risks('Risks for the field kit', [['Battery supplier stops', 2, 4], ['Water gets into the case', 3, 4], ['Too heavy for one person', 4, 3], ['Screen unreadable in the sun', 3, 3]]) }
    ]
  },
  {
    name: 'City Spectrum Survey',
    owner: 'bob',
    members: { dave: 'editor', erin: 'editor' },
    drawings: [
      { name: 'Survey - Where we measure', by: 'dave', make: coverage('Where we measure', [{ name: 'Library roof', at: [260, 220], range: 150, symbol: 'radio/spectrum-analyser' }, { name: 'Station', at: [620, 400], range: 180, symbol: 'radio/signal-detector' }, { name: 'Stadium', at: [960, 240], range: 150, symbol: 'radio/signal-detector' }, { name: 'Unknown source', at: [430, 580], range: 110, kind: 'jamming', symbol: 'radio/jammer' }], [['river', 820, 620], ['broadleaf-tree', 120, 560, 'Park']]) },
      { name: 'Survey - What we found, 400 to 480 MHz', by: 'bob', make: spectrum('What we found between 400 and 480 MHz', [400, 480], [['Weather balloons', 400, 406], ['Taxi radio', 410, 418], ['Amateur radio', 430, 440], ['Car keys', 433, 435], ['Building sites', 448, 455], ['Hospital pagers', 460, 463], ['Unknown', 467, 470]]) },
      { name: 'Survey - Wi-Fi band', by: 'bob', make: spectrum('Channels in the Wi-Fi band', [2400, 2490], [['Channel 1', 2401, 2423], ['Channel 6', 2426, 2448], ['Channel 11', 2451, 2473], ['Bluetooth', 2402, 2480], ['Microwave ovens', 2440, 2465]]) },
      { name: 'Survey - Finding the source', by: 'dave', make: network('Three bearings to one source', [['Van 1', 'radio/direction-finder', 0, 0], ['Van 2', 'radio/direction-finder', 4, 0], ['Van 3', 'radio/direction-finder', 0, 3], ['Source', 'radio/transmitter', 3, 2]], [['Van 1', 'Source', 'radar', '124°'], ['Van 2', 'Source', 'radar', '208°'], ['Van 3', 'Source', 'radar', '71°']]), comments: [['bob', 'The bearing of van 3 crosses the bridge. Please repeat it from the other side, @dave.']] },
      { name: 'Survey - Noise by hour', by: 'erin', make: bars('Noise at the station by hour', 'dB', [['6:00', 12], ['9:00', 27], ['12:00', 22], ['15:00', 21], ['18:00', 31], ['21:00', 16], ['0:00', 9]], ['Limit', 25]) },
      { name: 'Survey - Measuring day', by: 'dave', make: guide('Measuring day', 'Each team visits three places. Stay an hour at each one.', ['Park away from power lines.', 'Raise the antenna to 6 m.', 'Write down the time and the weather.', 'Record for 50 minutes.', 'Take a picture in each direction.', 'Send the files before you leave.'], ['icon/bus', 'antenna/discone', 'icon/camera']) },
      { name: 'Survey - Report', by: 'bob', make: slides([{ title: 'City spectrum survey', points: ['What we heard in one week', 'Twelve places, three teams'], symbol: 'icon/building' }, { title: 'Busiest places', points: ['The station at rush hour', 'The stadium on Saturday', 'The hospital is quiet, as it should be'], symbol: 'radio/spectrum-analyser' }, { title: 'One unknown source', points: ['Near the south bridge, at 468 MHz', 'Only on weekdays', 'Probably an old door opener'], symbol: 'radio/direction-finder' }, { title: 'What we suggest', points: ['Move the bus radios to 415 MHz', 'Replace the door opener', 'Measure again in the spring'], symbol: 'icon/flag' }]) },
      { name: 'Survey - Bus route from the air', by: 'dave', make: photo('Where the vans can stop', 14, [['Van 1', 180, 420], ['Van 2', 520, 200], ['No parking here', 760, 460]]) }
    ]
  },
  {
    name: 'Desert Dawn Exercise',
    owner: 'alice',
    members: { dave: 'editor', frank: 'viewer', carol: 'viewer' },
    drawings: [
      { name: 'Desert Dawn - Plan for the training day', by: 'dave', make: exercise('Training day, made-up units and terrain', [[unit('F', 'UCI', '-E'), 'Alpha', 180, 500], [unit('F', 'UCR', '-D'), 'Scouts', 300, 330], [unit('F', 'UUS', '-D'), 'Signals', 120, 620], [unit('H', 'UCI', '-D'), 'Red team', 900, 260], [unit('N', 'USM'), 'First aid', 420, 640]], [['Scouts first', points([340, 320], [520, 200], [760, 230])], ['Then Alpha', points([230, 480], [520, 420], [840, 300])]]) },
      { name: 'Desert Dawn - Radio plan', by: 'alice', make: table('Radio plan', [['Who', 'Callsign', 'Channel', 'Backup'], ['Command', 'Sunrise', '1', '5'], ['Alpha', 'Cactus', '2', '6'], ['Scouts', 'Lizard', '3', '6'], ['Red team', 'Coyote', '4', '7'], ['First aid', 'Oasis', '1', '5']], 'Everyone listens to channel 1 at every full hour.') },
      { name: 'Desert Dawn - Links under jamming', by: 'alice', make: network('What still works while the red team jams', [['Command', 'icon/tent', 0, 1], ['Relay', 'radio/repeater', 2, 0], ['Alpha', 'person/radio-operator', 4, 1], ['Scouts', 'person/soldier', 4, 3], ['Jammer', 'radio/jammer', 2, 3]], [['Command', 'Relay', 'radio', 'Channel 5'], ['Relay', 'Alpha', 'radio', 'Channel 6'], ['Command', 'Scouts', 'jammed', 'Channel 3'], ['Alpha', 'Scouts', 'radio', 'Channel 6']]), comments: [['dave', 'We lost the scouts for ten minutes last time. @alice should they start on the backup channel?'], ['alice', 'Yes, let us do that.']] },
      { name: 'Desert Dawn - Jamming zone', by: 'alice', make: coverage('Where the red team may jam', [{ name: 'Red team', at: [820, 300], range: 230, kind: 'jamming', symbol: 'radio/jammer' }, { name: 'Relay', at: [400, 260], range: 280, symbol: 'radio/repeater' }, { name: 'Command', at: [180, 560], range: 160, symbol: 'radio/manpack-radio' }], [['desert', 560, 640], ['mountains', 1060, 600], ['ridge', 620, 100]], [['Relay', 'Command', 'radio']]) },
      { name: 'Desert Dawn - Hours of the day', by: 'dave', make: plan('Training day by the hour', ['06:00', '07:00', '08:00', '09:00', '10:00', '11:00', '12:00'], [['Safety briefing', 0, 1, 'Everyone'], ['Set up the relay', 1, 1, 'Signals'], ['Scouts go out', 2, 2, 'Scouts'], ['Alpha moves', 3, 2, 'Alpha'], ['Jamming allowed', 3, 1, 'Red team'], ['Talk it over', 6, 1, 'Everyone']], [['Radio check', 2], ['All stop', 5]]) },
      { name: 'Desert Dawn - Who does what', by: 'alice', make: tree('Who does what', ['Exercise lead/Alice', 'Safety/Carol:Exercise lead/Alice', 'Blue team/Dave:Exercise lead/Alice', 'Red team/Bob:Exercise lead/Alice', 'Alpha:Blue team/Dave', 'Scouts:Blue team/Dave', 'Signals:Blue team/Dave', 'Jammer:Red team/Bob']) },
      { name: 'Desert Dawn - If someone gets hurt', by: 'dave', make: flow('If someone gets hurt', ['Call "All stop"', 'Can they walk?|Call first aid on channel 1', 'Walk to the tent together', 'Tell Carol', 'Go on when she says so']) },
      { name: 'Desert Dawn - Lessons', by: 'dave', make: ideas('What did we learn?', { 'Keep doing': ['Radio check every hour', 'Two people at the relay', 'Short messages'], 'Do differently': ['More water', 'Start on the backup channel', 'Maps with a grid'], 'Try next time': ['A night exercise', 'Drones for the scouts'], 'Thank': ['The ranch, for the land', 'Carol, for the sandwiches'] }) }
    ]
  },
  {
    name: 'Sales and Briefings',
    owner: 'frank',
    members: { alice: 'editor' },
    drawings: [
      { name: 'Company introduction', by: 'frank', make: slides([{ title: 'Who we are', points: ['Six people', 'Radios, radars and antennas', 'From idea to installation'], symbol: 'icon/users-group' }, { title: 'What we make', points: ['Radar for harbors', 'Links for drones', 'Relays for places without power'], symbol: 'antenna/phased-array' }, { title: 'How we work', points: ['We measure before we promise', 'You talk to the people who build it', 'We come back after a year'], symbol: 'icon/star' }]), with: { bob: 'viewer', carol: 'viewer', dave: 'viewer', erin: 'viewer' } },
      { name: 'Offers this year', by: 'frank', make: board('Offers this year', { 'First talk': ['Ferry company: radar on two ships', 'Ski resort: mountain radio'], 'Offer sent': ['Airport: bird radar', 'County: relay number two'], 'Won': ['Harbor Watch', 'Mesa Relay'], 'Lost': ['Mine: tunnel radio'] }) },
      { name: 'From first call to contract', by: 'frank', make: flow('From first call to contract', ['Someone calls', 'Can we help?|Suggest another company', 'Visit the place', 'Write the offer', 'Offer accepted?|Ask why, and learn', 'Start the project']) },
      { name: 'Bird radar for the airport', by: 'alice', make: coverage('Bird radar for the airport', [{ name: 'Radar', at: [560, 380], range: 330, kind: 'rings' }, { name: 'Camera', at: [240, 200], range: 200, kind: 'beam', towards: 130, symbol: 'icon/camera' }], [['lake', 1000, 620, 'Ducks'], ['forest', 180, 640], ['swamp', 980, 120, 'Herons']]), comments: [['frank', '@alice They asked if it also sees drones. What can I tell them?'], ['alice', 'Larger ones, up to about 3 km.']] },
      { name: 'Prices of the bird radar', by: 'frank', make: classified('CUI', table('Offer for the airport', [['Item', 'Number', 'Price', 'Total'], ['Radar', '1', '$84,000', '$84,000'], ['Camera', '2', '$6,500', '$13,000'], ['Installation', '10 days', '$1,200', '$12,000'], ['Training', '2 days', '$1,000', '$2,000'], ['Total', '', '', '$111,000']], 'Valid for 60 days. Yearly service is not included.')) },
      { name: 'Trade show stand', by: 'frank', make: floor('Stand at the trade show', [['Demo area', 0, 0, 6, 4], ['Talks', 6, 0, 4, 4], ['Storage', 0, 4, 3, 2], ['Counter', 3, 4, 7, 2]], [['radio/search-radar', 1.5, 2.2, 'Radar model'], ['icon/drone', 4, 2.2, 'Drone'], ['icon/device-desktop', 8, 1.6], ['icon/users-group', 8, 3], ['icon/user', 6.5, 5.2]]) },
      { name: 'Sales by quarter', by: 'frank', make: bars('Sales by quarter', 'Thousands of dollars', [['Q1', 140], ['Q2', 210], ['Q3', 185], ['Q4', 260]], ['Goal', 200]) },
      { name: 'What customers ask', by: 'frank', make: ideas('What do customers ask most?', { 'Before they buy': ['How far does it reach?', 'Do we need a permit?', 'Can we try it first?'], 'After they buy': ['Who do we call at night?', 'Can we add a second one?', 'How do we clean it?'] }) }
    ]
  },
  {
    name: 'Office and New People',
    owner: 'carol',
    members: { alice: 'owner', bob: 'editor', dave: 'editor', erin: 'editor', frank: 'editor' },
    drawings: [
      { name: 'Who is who', by: 'alice', make: tree('Who is who', ['Alice Archer/Systems lead', 'Bob Baker/Radio:Alice Archer/Systems lead', 'Carol Carter/Mechanics and tests:Alice Archer/Systems lead', 'Dave Dixon/Field work:Alice Archer/Systems lead', 'Erin Ellis/Software:Alice Archer/Systems lead', 'Frank Foster/Projects and sales:Alice Archer/Systems lead']) },
      { name: 'Office floor plan', by: 'carol', make: floor('Our office', [['Workshop', 0, 0, 8, 5], ['Software', 8, 0, 6, 5], ['Kitchen', 0, 5, 4, 4], ['Meeting room', 4, 5, 6, 4], ['Entrance', 10, 5, 4, 4]], [['icon/device-laptop', 9.5, 2.5, 'Erin'], ['icon/device-laptop', 12.5, 2.5, 'Alice'], ['radio/spectrum-analyser', 2, 2.5, 'Bob'], ['icon/user', 5.5, 2.5, 'Carol'], ['icon/users-group', 7, 7.2], ['icon/flame', 2, 7.2, 'Stove']]), comments: [['erin', 'Can we swap the kitchen and the meeting room? The coffee machine is loud.'], ['dave', 'No.']] },
      { name: 'Your first week', by: 'alice', make: guide('Your first week', 'Welcome! Ask anything, as often as you like.', ['Get your key and laptop from Carol.', 'Have lunch with everyone on Monday.', 'Visit the test range with Bob.', 'Make a drawing in Duranva.', 'Go along on a site visit with Dave.', 'Tell Alice on Friday what surprised you.'], ['icon/key', 'icon/device-laptop', 'icon/users']) },
      { name: 'Network in the office', by: 'erin', make: network('Network in the office', [['Internet', 'icon/world', 2, 0], ['Router', 'icon/router', 2, 1], ['Server', 'icon/server', 0, 2], ['Wi-Fi', 'icon/wifi', 2, 2], ['Printer', 'icon/device-desktop', 4, 2], ['Laptops', 'icon/device-laptop', 1, 3], ['Phones', 'icon/device-mobile', 3, 3]], [['Internet', 'Router', 'wired'], ['Router', 'Server', 'wired'], ['Router', 'Wi-Fi', 'wired'], ['Router', 'Printer', 'wired'], ['Wi-Fi', 'Laptops', 'radio'], ['Wi-Fi', 'Phones', 'radio']]) },
      { name: 'Ordering parts', by: 'carol', make: flow('Ordering parts', ['You need a part', 'In stock?|Ask Carol to order it', 'Take it and write it down', 'Fewer than five left?|Nothing else to do', 'Tell Carol']) },
      { name: 'Holidays', by: 'frank', make: plan('Holidays this summer', ['June 1', 'June 15', 'July 1', 'July 15', 'August 1', 'August 15'], [['Alice', 2, 2, 'Alice'], ['Bob', 0, 1, 'Bob'], ['Carol', 3, 1, 'Carol'], ['Dave', 4, 2, 'Dave'], ['Erin', 1, 1, 'Erin'], ['Frank', 5, 1, 'Frank']]) },
      { name: 'Radio words explained', by: 'bob', make: table('Radio words explained', [['Word', 'What it means'], ['Gain', 'How much an antenna concentrates its signal'], ['Beam width', 'How wide the strongest part is'], ['Side lobe', 'Signal that goes where you do not want it'], ['Noise', 'Everything you receive but did not ask for'], ['Line of sight', 'Nothing stands between two antennas']], 'Ask Bob if a word is missing.') },
      { name: 'Ideas for the summer party', by: 'erin', make: ideas('Ideas for the summer party', { 'Where': ['At the lake', 'On the mesa', 'In the workshop'], 'Food': ['Tacos', 'Everyone brings something', 'Not the pizza from last year'], 'Games': ['Find the hidden transmitter', 'Throw an old antenna'], 'Music': ['Bob plays guitar', 'A list that anyone can add to'] }), comments: [['bob', 'I only know four songs.'], ['frank', 'Those four are fine, @bob.']] }
    ]
  }
]

/** Not in a folder: people's own drawings, and some that were shared directly. */
export const loose: readonly Sample[] = [
  { name: 'Start here', by: 'alice', with: { bob: 'editor', carol: 'editor', dave: 'editor', erin: 'editor', frank: 'editor' }, make: guide('Welcome to the demo', 'You are now part of a small made-up company. Everything here can be changed, and it is all gone when the demo ends.', ['Open a drawing from one of the project folders.', 'Follow the yellow note in it, which suggests something to try.', 'Sign in as someone else in a second window, and draw together.', 'Leave a comment and call someone by typing @ and their name.', 'Make a drawing of your own and share it.', 'Tell us what felt odd, with Report a problem in the Help menu.'], ['icon/flag', 'icon/users', 'icon/star']) },
  { name: 'Weekly meeting', by: 'alice', with: { bob: 'editor', carol: 'editor', dave: 'editor', erin: 'editor', frank: 'editor' }, make: board('Weekly meeting', { 'Good news': ['The north radar runs', 'The county wants a second relay'], 'Problems': ['The south radar is late', 'The van needs new tires'], 'Decide today': ['Who goes to the trade show?', 'Order the plastic case?'], 'Next week': ['Training at the harbor'] }), comments: [['frank', '@dave Can you go to the trade show with me?']] },
  { name: 'Radar idea for small boats', by: 'alice', with: { bob: 'viewer' }, make: blocks('Radar for small boats', [['Flat antenna', 'Battery'], ['Processor', 'Charger'], ['Phone app']], [['Flat antenna', 'Processor'], ['Battery', 'Processor'], ['Charger', 'Battery'], ['Processor', 'Phone app', 'Wi-Fi']]) },
  { name: 'Goals for next year', by: 'alice', with: { frank: 'editor' }, make: ideas('Goals for next year', { 'Products': ['A radar for small boats', 'Field kit under 9 kg'], 'People': ['Hire a second software person', 'More time in the field'], 'Customers': ['Two harbors', 'One airport'], 'Us': ['No work on Fridays in July'] }) },
  { name: 'Antenna sketch for the van', by: 'bob', with: { dave: 'editor' }, make: pattern('Antenna on the roof of the van', 'antenna/discone', [[0, 0.8, 100], [180, 0.8, 100], [90, 0.7, 60], [270, 0.7, 60]], ['Works from 100 to 1300 MHz', 'Nearly the same all round', 'Needs 60 cm of free roof']) },
  { name: 'Bandwidth notes', by: 'bob', make: spectrum('Where can the new link go?', [5700, 5900], [['Skylark', 5725, 5745], ['Weather radar', 5780, 5800], ['Free', 5805, 5835], ['Toll gates', 5855, 5875]]) },
  { name: 'Songs I can play', by: 'bob', make: table('Songs I can play', [['Song', 'Key', 'How well'], ['Slow blues', 'E', 'Fine'], ['Campfire song', 'G', 'Good'], ['Something in D', 'D', 'Halfway'], ['Happy birthday', 'C', 'Good']], 'Practice before the summer party.') },
  { name: 'Mast bracket', by: 'carol', with: { bob: 'viewer', dave: 'viewer' }, make: table('Bracket for the radar mast', [['Part', 'Material', 'Size'], ['Plate', 'Steel', '300 x 200 x 8 mm'], ['Clamp', 'Steel', '89 mm pipe'], ['Bolts', 'Stainless steel', 'M12 x 80, 4 pieces'], ['Washer', 'Nylon', 'M12, 8 pieces']], 'Paint it after drilling, or it rusts at the holes.') },
  { name: 'Workshop wish list', by: 'carol', with: { alice: 'viewer' }, make: bars('What the workshop needs', 'Dollars', [['Drill press', 900], ['Vise', 240], ['Lights', 380], ['Heater', 520]]) },
  { name: 'Packing the van', by: 'dave', with: { carol: 'editor' }, make: floor('Packing the van', [['Tools', 0, 0, 3, 2], ['Mast parts', 3, 0, 5, 2], ['Radios', 0, 2, 3, 2], ['Free', 3, 2, 5, 2]], [['radio/manpack-radio', 1, 3.2], ['radio/generator', 4.5, 3.1, 'Generator'], ['icon/tower', 6, 1.2]]) },
  { name: 'Weather and wind limits', by: 'dave', with: { alice: 'viewer', bob: 'viewer', carol: 'viewer' }, make: bars('Strongest wind for each job', 'Miles per hour', [['Raise a mast', 15], ['Climb', 20], ['Fly the drone', 25], ['Drive the van', 45]]) },
  { name: 'Hike on Saturday', by: 'dave', with: { erin: 'editor', bob: 'editor' }, make: profile('Hike on Saturday', [40, 60, 90, 130, 170, 210, 190, 140, 90, 50], ['Parking', 5], ['Lake', 5], '9 miles') },
  { name: 'Map without internet', by: 'erin', with: { bob: 'viewer' }, make: messages('Map without internet', ['App', 'Storage', 'Map server'], [[0, 1, 'Is this tile here?'], [1, 0, 'No'], [0, 2, 'Send the tile'], [2, 0, 'Tile'], [0, 1, 'Keep it for later'], [0, 1, 'Is this tile here?'], [1, 0, 'Yes']]) },
  { name: 'New settings screen', by: 'erin', with: { dave: 'editor' }, make: screen('Settings', ['Radio', 'Screen', 'Sound', 'About'], ['Channel names', 'Brightness', 'Volume', 'Version'], 'Save') },
  { name: 'Budget for the harbor', by: 'frank', with: { alice: 'viewer' }, make: table('Budget for Harbor Watch', [['Part', 'Planned', 'Spent', 'Left'], ['Masts', '$32,000', '$31,200', '$800'], ['Radars', '$96,000', '$48,000', '$48,000'], ['Cables', '$9,000', '$9,700', '-$700'], ['Travel', '$6,000', '$2,100', '$3,900']], 'The cables were more expensive because of the longer trench.') },
  { name: 'Bike route to the office', by: 'frank', make: photo('Bike route to the office', 21, [['Home', 130, 200], ['Coffee', 470, 300], ['Office', 830, 340]]) },
  { name: 'Talk for the school', by: 'frank', with: { carol: 'editor' }, make: slides([{ title: 'What does a radar do?', points: ['It shouts, and listens for the echo', 'Just like a bat'], symbol: 'radio/search-radar' }, { title: 'Try it yourself', points: ['Clap in front of a large wall', 'Count until you hear it back', 'Sound takes 3 seconds for a kilometer'], symbol: 'terrain/cliff' }]) }
]
