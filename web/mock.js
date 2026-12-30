// Invented sample data. Replaced by API calls in later stages.
const PLACES = [['IL','Springfield','62701'],['MA','Springfield','01103'],['CA','Oakland','94612'],['TX','Austin','78701']]
  .map(([state, city, zip]) => ({state, city, zip}));
const STATES = 'AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
const ago = min => new Date(Date.now() - min * 60000);
const HISTORY = [
  {type:'official', title:'NWS: Flood Warning', sent:ago(20), text:'Sample text. Flooding is occurring or expected.', source:'Sample issuing office. A source link appears here with live data.'},
  {type:'forecast', title:'Forecast: heat at or above your 100°F limit', sent:ago(1500), text:'Sample: forecast high 102°F.', source:'From NWS forecast data (sample). Not an official warning.'}
];
