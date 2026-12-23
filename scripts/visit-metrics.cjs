// Input is a set of complete, monthly sums from Events > TOTAL. Never add VISITORS.
// D0 includes existing holders and first additions during the opening KST day.
function metrics(input) {
  const {month,through,complete,openSaved,openEmpty,addedDay0,addedLater,returnedSaved,returnedEmpty}=input
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !/^\d{4}-\d\d-\d\d$/.test(through) ||
      new Date(through).toISOString().slice(0,10)!==through || complete!==true) throw Error("Incomplete totals")
  const counts=[openSaved,openEmpty,addedDay0,addedLater,returnedSaved,returnedEmpty]
  if (counts.some(x=>!Number.isSafeInteger(x)||x<0)||addedDay0+addedLater>openEmpty) throw Error("Invalid counts")
  const users=openSaved+openEmpty, saved=openSaved+addedDay0, empty=openEmpty-addedDay0
  if (returnedSaved>saved || returnedEmpty>empty) throw Error("Returns exceed cohort")
  const end=new Date(month+"-01T00:00:00Z")
  end.setUTCMonth(end.getUTCMonth()+1);end.setUTCDate(0)
  const closed=through>=end.toISOString().slice(0,10)
  end.setUTCDate(end.getUTCDate()+34)
  const throughNeeded=end.toISOString().slice(0,10), mature=through>=throughNeeded
  const active=closed?users:null
  const registered=saved+addedLater
  const share=closed&&users?registered/users:null
  const conversion=closed&&openEmpty?(addedDay0+addedLater)/openEmpty:null
  const savedRate=mature&&saved?returnedSaved/saved:null
  const emptyRate=mature&&empty?returnedEmpty/empty:null
  const multiple=savedRate!==null&&emptyRate!==null&&emptyRate>0?savedRate/emptyRate:null
  return {month,through,throughNeeded,active,registered:closed?registered:null,share,conversion,
    openDayGroups:{saved,empty},savedRate,emptyRate,multiple,
    indicators:[active===null?null:active>=10000,share===null?null:share>=.03,
      multiple===null?null:BigInt(returnedSaved)*BigInt(empty)>=2n*BigInt(returnedEmpty)*BigInt(saved)]}
}
module.exports={metrics}
if(require.main===module){
  const input=JSON.parse(require('node:fs').readFileSync(process.argv[2],"utf8"))
  console.log(JSON.stringify(metrics(input),null,2))
}
