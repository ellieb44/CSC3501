const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

const source=fs.readFileSync(
 path.join(__dirname,'achievements.js'),
 'utf8'
);

function createEnvironment(storage=new Map()){
 const context={
  window:{
   addEventListener(){}
  },

  localStorage:{
   getItem(key){
    return storage.get(key)??null;
   },

   setItem(key,value){
    storage.set(key,String(value));
   },

   removeItem(key){
    storage.delete(key);
   }
  },

  document:{
   getElementById(){
    return null;
   }
  },

  setTimeout(){},
  console
 };

 vm.createContext(context);
 vm.runInContext(source,context);

 return {
  achievements:context.window.cpuAchievements,
  storage
 };
}
test('Achievement system contains ten unique achievements',()=>{
 const {achievements}=createEnvironment();
 const all=achievements.getAll();

 assert.equal(all.length,10);
 assert.equal(new Set(all.map(a=>a.id)).size,10);
 assert.equal(achievements.getCount(),0);
});

test('First Escape unlocks after completing one level',()=>{
 const {achievements}=createEnvironment();

 achievements.evaluateProgression([
  0,null,null,null,null,null
 ]);

 assert.equal(
  achievements.isUnlocked('first-escape'),true
 );
});

test('CPU Master requires all six completed levels',()=>{
 const {achievements}=createEnvironment();

 achievements.evaluateProgression([3,3,3,3,3,null]);

 assert.equal(
  achievements.isUnlocked('cpu-master'),false
 );

 achievements.evaluateProgression([3,3,3,3,3,0]);

 assert.equal(
  achievements.isUnlocked('cpu-master'),true
 );
});

test('Star Collector requires all eighteen stars',()=>{
 const {achievements}=createEnvironment();

 achievements.evaluateProgression([3,3,3,3,3,2]);

 assert.equal(
  achievements.isUnlocked('star-collector'),false
 );

 achievements.evaluateProgression([3,3,3,3,3,3]);

 assert.equal(
  achievements.isUnlocked('star-collector'),true
 );
});

test('Bug Destroyer requires six unique bosses',()=>{
 const {achievements}=createEnvironment();

 for(let i=0;i<6;i++){
  achievements.recordBossDefeat(0);
 }

 assert.equal(
  achievements.isUnlocked('bug-destroyer'),false
 );

 for(let i=1;i<6;i++){
  achievements.recordBossDefeat(i);
 }

 assert.equal(
  achievements.isUnlocked('bug-destroyer'),true
 );
});

test('Knowledge Expert requires 25 manual correct answers',()=>{
 const {achievements}=createEnvironment();

 for(let i=0;i<24;i++){
  achievements.recordAnswer({correct:true});
 }

 achievements.recordAnswer({
  correct:true,
  skipped:true
 });

 achievements.recordAnswer({
  correct:true,
  automatic:true
 });

 achievements.recordAnswer({correct:false});

 assert.equal(
  achievements.isUnlocked('knowledge-expert'),false
 );

 achievements.recordAnswer({correct:true});

 assert.equal(
  achievements.isUnlocked('knowledge-expert'),true
 );
});

test('Redemption requires a correct manual recovery answer',()=>{
 const {achievements}=createEnvironment();

 achievements.recordAnswer({
  correct:false,
  recovery:true
 });

 assert.equal(
  achievements.isUnlocked('redemption'),false
 );

 achievements.recordAnswer({
  correct:true,
  recovery:true
 });

 assert.equal(
  achievements.isUnlocked('redemption'),true
 );
});

test('Perfect Processor requires flawless manual answers',()=>{
 const {achievements}=createEnvironment();

 achievements.beginLevel();
 achievements.recordAnswer({correct:false});
 achievements.recordAnswer({correct:true});
 achievements.recordLevelCompletion([3]);

 assert.equal(
  achievements.isUnlocked('perfect-processor'),false
 );

 achievements.beginLevel();
 achievements.recordAnswer({correct:true});
 achievements.recordLevelCompletion([3]);

 assert.equal(
  achievements.isUnlocked('perfect-processor'),true
 );
});

test('Independent Thinker rejects assisted stories',()=>{
 const {achievements}=createEnvironment();

 achievements.beginStory();
 achievements.beginLevel();

 achievements.recordAnswer({
  correct:true,
  skipped:true
 });

 achievements.recordLevelCompletion([3,3,3,3,3,3]);

 assert.equal(
  achievements.isUnlocked('independent-thinker'),false
 );

 achievements.beginStory();
 achievements.beginLevel();
 achievements.recordAnswer({correct:true});
 achievements.recordLevelCompletion([3,3,3,3,3,3]);

 assert.equal(
  achievements.isUnlocked('independent-thinker'),true
 );
});

test('Power Surge requires ten ability pickups',()=>{
 const {achievements}=createEnvironment();

 for(let i=0;i<9;i++){
  achievements.recordPowerUp();
 }

 assert.equal(
  achievements.isUnlocked('power-surge'),false
 );

 achievements.recordPowerUp();

 assert.equal(
  achievements.isUnlocked('power-surge'),true
 );
});

test('System Overclock requires 600 seconds of gameplay',()=>{
 const {achievements}=createEnvironment();

 for(let i=0;i<599;i++){
  achievements.recordPlayTime(1);
 }

 assert.equal(
  achievements.isUnlocked('system-overclock'),false
 );

 achievements.recordPlayTime(1);

 assert.equal(
  achievements.isUnlocked('system-overclock'),true
 );
});
test('Unlocked achievements persist after reloading',()=>{
 const first=createEnvironment();

 first.achievements.unlock('first-escape');

 const second=createEnvironment(first.storage);

 assert.equal(
  second.achievements.isUnlocked('first-escape'),true
 );
});

test('Duplicate unlocks do not increase achievement count',()=>{
 const {achievements}=createEnvironment();

 assert.equal(
  achievements.unlock('first-escape'),true
 );

 assert.equal(
  achievements.unlock('first-escape'),false
 );

 assert.equal(achievements.getCount(),1);
});

test('Unknown achievement identifiers are rejected',()=>{
 const {achievements}=createEnvironment();

 assert.equal(
  achievements.unlock('invalid-achievement'),false
 );

 assert.equal(achievements.getCount(),0);
});

test('Partial knowledge progress persists after reloading',()=>{
 const first=createEnvironment();

 for(let i=0;i<10;i++){
  first.achievements.recordAnswer({correct:true});
 }

 const second=createEnvironment(first.storage);

 const achievement=second.achievements.getAll().find(
  a=>a.id==='knowledge-expert'
 );

 assert.equal(achievement.progress,10);
});

test('Corrupted achievement storage is handled safely',()=>{
 const storage=new Map([
  ['cpuEscapeAchievements','invalid-json'],
  ['cpuEscapeKnowledgeProgress','invalid-json'],
  ['cpuEscapeDefeatedBosses','invalid-json'],
  ['cpuEscapeAchievementActivity','invalid-json']
 ]);

 const {achievements}=createEnvironment(storage);

 assert.equal(achievements.getCount(),0);
 assert.equal(achievements.getAll().length,10);
});

test('Invalid playtime values do not increase progress',()=>{
 const {achievements}=createEnvironment();

 achievements.recordPlayTime(-10);
 achievements.recordPlayTime(Infinity);
 achievements.recordPlayTime(NaN);

 const achievement=achievements.getAll().find(
  a=>a.id==='system-overclock'
 );

 assert.equal(achievement.progress,0);
});

test('Story assistance eligibility persists after reloading',()=>{
 const first=createEnvironment();

 first.achievements.beginStory();
 first.achievements.recordAnswer({
  correct:true,
  automatic:true
 });

 const second=createEnvironment(first.storage);

 second.achievements.recordLevelCompletion([
  3,3,3,3,3,3
 ]);

 assert.equal(
  second.achievements.isUnlocked('independent-thinker'),
  false
 );
});