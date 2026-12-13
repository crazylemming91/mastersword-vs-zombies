/* Tagesgeschichten: Der alte Zauberer erzählt jeden Tag eine neue kleine Geschichte über Schloss Berzom und die Brüder.
   Die erste Unterhaltung an einem neuen Tag ist die Geschichte, danach kommen wie immer die Tipps.
   Gehörte Geschichten stehen im Schatzsucher-Tagebuch (mods/diary.js) zum Nachlesen.
   Die Geschichten sind Vorschläge und können jederzeit umgeschrieben werden. Für Tests: G.shared.tales */
MVZ.mod('tales',function(G){
  'use strict';
  const {HOOK}=G;
  const TALES=[
    ['Wie alles begann','Vor langer Zeit war Schloss Berzom das fröhlichste Schloss im ganzen Land. Jeden Abend wurde dort Musik gespielt. Bis eines Nachts ein grüner Nebel aus dem Sumpf kroch.'],
    ['Der grüne Nebel','Wer den grünen Nebel einatmete, wurde müde und langsam und am Ende ein Zombie. Nur wer ein Schwert aus reinem Herzen trug, blieb verschont. Darum heißt dein Schwert Mastersword.'],
    ['Die Prinzessin','Die Prinzessin von Berzom war die beste Bogenschützin im Schloss. Als die Zombies kamen, schloss sie sich im höchsten Turm ein und schickte Briefe mit Tauben in alle Welten.'],
    ['Der Zombieboss','Der Zombieboss war einmal ein Gärtner, der zu viel vom Sumpfwasser getrunken hat. Seitdem wächst er und wächst er. Heute ist er dreimal so groß wie du.'],
    ['Fünf Brüder','Der Zombieboss hat fünf Brüder. Jeder hat einen Trick, den er jahrelang geübt hat. Sie streiten sich ständig, wer der stärkste ist. Einig sind sie sich nur beim Essen.'],
    ['Butterbirne','Butterbirne ist der älteste Bruder. Er ist so weich, dass er beim Laufen quietscht. Aber unterschätz ihn nicht: Wenn er wütend wird, rollt er wie eine Kugel.'],
    ['Matschmelone','Matschmelone stampft so fest auf, dass die Erde wackelt. Als Kind hat er so lange auf einer Stelle gestampft, bis dort ein Teich entstand. Den gibt es heute noch.'],
    ['Rumpelrübe','Rumpelrübe rennt immer geradeaus. Kurven mag er nicht. Einmal ist er durch drei Mauern und einen Heuhaufen gerannt, nur weil jemand „Mittagessen!“ gerufen hat.'],
    ['Brutzelbart','Brutzelbart hat sich beim Kochen den Bart verbrannt und seitdem glüht er. Er zieht Feuerlinien über den Boden. Darum: Lauf nie dahin, wo es rot leuchtet.'],
    ['Nebelnase','Nebelnase kann verschwinden und woanders wieder auftauchen. Leider niest er dabei immer. Wer gut hinhört, weiß also, wo er gleich erscheint.'],
    ['Das Spiegelbild','Ganz hinten im Schloss gibt es einen Spiegel, der nicht nur zeigt, sondern auch nachmacht. Wer hineinschaut, muss gegen sich selbst kämpfen. Mutig sein hilft.'],
    ['Die Dorfbewohner','Gregor, Rosa, Fridolin, Malve, Bruno und Lina wohnten früher im Dorf unter dem Schloss. Die Zombies haben sie in Käfige gesperrt. Jeder, den du befreist, macht das Lager lebendiger.'],
    ['Der alte Zauberer','Und ich? Ich war der Hofzauberer von Berzom. Als der Nebel kam, habe ich mich in eine Teekanne verwandelt. Erst nach drei Wochen hat mich jemand wieder zurückgezaubert.'],
    ['Das Lager','Das Lager wurde von den ersten Flüchtlingen aus Berzom gebaut. Der Zaun ist aus den Brettern der alten Schlossküche. Darum riecht er bei Regen nach Pfannkuchen.'],
    ['Der Frostgipfel','Auf dem Frostgipfel wohnt der Eisriese. Er war früher Eismacher im Schloss. Jetzt friert er alles ein, was er mag. Leider mag er alles.'],
    ['Der Gruselsumpf','Im Gruselsumpf kocht die Sumpfhexe ihre Suppe. Aus dieser Suppe kommt der grüne Nebel. Wer die Hexe besiegt, macht die Luft in allen Welten ein bisschen klarer.'],
    ['König Kohlrabius','König Kohlrabius sitzt auf dem Thron von Berzom, obwohl er gar kein echter König ist. Er hat sich die Krone einfach aufgesetzt. Sie ist ihm viel zu groß.'],
    ['Der Turm der Prüfungen','Den Turm der Prüfungen hat der erste König von Berzom gebaut. Wer alle 50 Stockwerke schafft, so heißt es, darf sich einen Wunsch aussuchen. Bisher hat es keiner geschafft.'],
    ['Die Drachen-Sage','Über den Lava-Inseln kreist ein Zombie-Drache. Er hasst Pfeile, weil sie ihn kitzeln. Wer ihn besiegen will, braucht einen guten Bogen und viel Geduld.'],
    ['Die Münz-Kiste','An der Münz-Kiste im Lager prägen gerettete Wanderer neue Münzen. Sie singen beim Hämmern. Wenn du genau hinhörst, singen sie ein Lied über dich.'],
    ['Der Riss','Manchmal tragen Zombies kleine Splitter bei sich, die seltsam leuchten. Die Alten sagen, das sind Stücke eines Risses zu einer anderen Welt. Wer weiß, was dahinter wartet?'],
    ['Die Wappen','Früher hatte jede Familie in Berzom ein Wappen. Wer eine eigene Fahne im Lager hisst, zeigt allen Zombies: Hier wohnt jemand, der keine Angst hat.'],
    ['Das Kochbuch','Rosa hat ein altes Kochbuch aus dem Schloss gerettet. Die Rezepte brauchen Zutaten aus allen Welten. Das beste Rezept heißt „Mut-Suppe“. Was drin ist, verrät sie nicht.'],
    ['Der Zombie-Zoo','Nicht alle Zombies sind böse. Manche Mini-Zombies wollen nur spielen. Lina sagt, man darf sie nur nicht nach Mitternacht füttern. Warum, weiß keiner.'],
    ['Die Wetter-Geister','Das Wetter in Berzom wird von drei Geistern gemacht: einem für Sonne, einem für Regen und einem für Gewitter. Wenn sie streiten, gibt es Hagel.'],
    ['Der Kürbis-Ball','Im Herbst spielen die Lagerbewohner mit einem Kürbis Fußball. Die Zombies wollten mitspielen. Jetzt gibt es jedes Jahr ein Spiel Lager gegen Zombies.'],
    ['Der Erfinder','Es heißt, die ganze Welt von Berzom hat sich ein Junge ausgedacht. Irgendwo gibt es einen geheimen Raum, in dem eine Statue von ihm steht. Wer ihn findet, darf stolz sein.'],
    ['Ein Geheimnis','Ich verrate dir ein Geheimnis: Die Prinzessin hat in jedem Brief ein Wort versteckt. Wenn du alle Wörter kennst, weißt du, was sie sich am meisten wünscht. Es ist Kuchen.'],
    ['Der Held','Die Leute im Lager erzählen sich jeden Abend von dir. Wie du die Brüder besiegt hast. Wie du die Prinzessin befreien willst. Für sie bist du schon jetzt ein Held.'],
    ['Morgen','Für heute habe ich genug erzählt. Morgen fange ich wieder von vorne an. Geschichten werden nämlich besser, wenn man sie zweimal hört.']];
  const pad=n=>String(n).padStart(2,'0');
  let nowFn=()=>new Date();
  const today=()=>{const d=nowFn();return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());};
  const data=()=>G.data('tales',{n:0,last:'',heard:[]});
  const pending=()=>data().last!==today();
  // gibt [Kopf, Text, Fuß] zurück und merkt sich den Tag
  function tell(){const d=data(),i=d.n%TALES.length,t=TALES[i];d.last=today();d.n++;if(!d.heard.includes(i))d.heard.push(i);
    if(G.shared.album&&d.heard.length>=TALES.length)try{G.shared.album.give('tales_all');}catch(e){}
    try{const m=G.shared.mp;if(m&&m.online&&m.online()&&!m.inEvent)m.syncEvent('tales:told',{});}catch(e){}   // 13.12.: alle hören zu
    return['Geschichte des Tages: '+t[0],t[1],'Morgen erzähle ich dir die nächste. Sprich mich nochmal an für einen Tipp.'];}
  /* 13.12. Mehrspieler (mods/mp.js): Erzählt der Zauberer einem die Tagesgeschichte, hören alle Mitspieler mit (jeder seine nächste Geschichte). */
  (G.mpEvents=G.mpEvents||{})['tales:told']={fn:(x,i)=>{if(i.mine||i.late||!pending())return;const w=G.shared.wizard,t=tell();
    let who='Ein Mitspieler';try{who=G.shared.mp.nameOf(i.from);}catch(e){}
    if(w&&w.say)w.say(t[0],t[1],who+' hört auch zu.');else G.toast(t[0]);}};
  if(G.shared.album)G.shared.album.def('tales_all','Alle Geschichten gehört','#7d6bd1',true,'Besonderes');
  if(G.achDef)G.achDef('tl_7','Gute Zuhörer','Hör dir 7 Tagesgeschichten an',()=>data().heard.length>=7,2);
  HOOK.hud.push(st=>{if(pending()&&G.inLager(G.P.x,G.P.z)&&G.shared.wizard&&data().n>0)st.push('Der Zauberer hat eine neue Geschichte');});
  G.shared.tales={TALES,data,pending,tell,today,setNow(f){nowFn=f;}};
});
