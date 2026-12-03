// Location lists for the State -> District -> Block -> Village dropdowns.
// india.json: all states/UTs, their districts and development blocks
//   (from the ISC-licensed npm package "india-location-data").
// tvm_villages.json: village / post-office names in Tiruvannamalai district
//   (from the India Post directory in the MIT-licensed npm package "india-pincode").
//   The source does not say which block each village is in, so all of them are
//   offered under every block of the district.
import INDIA from './india.json'
import TVM_VILLAGES from './tvm_villages.json'

// Approximate block headquarters, used to place a newly chosen village on the map.
export const BLOCK_POS = {
  'Tamil Nadu|Tiruvannamalai': {
    Tiruvannamalai: [12.23, 79.07], Keelpennathur: [12.25, 79.23], Thandrampet: [12.16, 78.94], Chengam: [12.31, 78.79],
    Pudupalayam: [12.38, 78.92], Kalasapakkam: [12.43, 79.11], Polur: [12.51, 79.12], 'Jawathu Hills': [12.6, 78.89],
    Chetput: [12.46, 79.34], Arani: [12.67, 79.29], 'West Arani': [12.66, 79.23], Thurinjapuram: [12.3, 79.17],
    Pernamallur: [12.55, 79.43], Anakkavur: [12.62, 79.5], Cheyyar: [12.66, 79.54], Vembakkam: [12.72, 79.65],
    Vandavasi: [12.5, 79.6], Thellar: [12.4, 79.55],
  },
}
export const DISTRICT_POS = { 'Tamil Nadu|Tiruvannamalai': [12.23, 79.07] }

export const geoStates = () => INDIA.states
export const geoDistricts = (state) => INDIA.districts[state] || []
export const geoBlocks = (state, district) => INDIA.blocks[state + '|' + district] || []
export const geoVillages = (state, district) => (state === 'Tamil Nadu' && district === 'Tiruvannamalai' ? TVM_VILLAGES : [])
export const geoPos = (state, district, block) => BLOCK_POS[state + '|' + district]?.[block] || DISTRICT_POS[state + '|' + district] || null
