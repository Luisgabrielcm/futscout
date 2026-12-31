import type {Locale} from './config'
import type {TrophyRecord} from '../clubTrophies'

// Generic archive labels are translated; official competition names stay intact.
const genericNames:Record<string,string>={
  'Campeonato Austríaco':'Austrian Championship','Campeonato Belga':'Belgian Championship',
  'Campeonato Búlgaro':'Bulgarian Championship','Campeonato Chinês':'Chinese Championship',
  'Campeonato Croata':'Croatian Championship','Campeonato Cipriota':'Cypriot Championship',
  'Campeonato Dinamarquês':'Danish Championship','Campeonato Finlandês':'Finnish Championship',
  'Campeonato Grego':'Greek Championship','Campeonato Húngaro':'Hungarian Championship',
  'Campeonato de Liechtenstein (1934–1937)':'Liechtenstein Championship (1934–1937)',
  'Campeonato Neerlandês':'Dutch Championship','Campeonato Norueguês':'Norwegian Championship',
  'Campeonato Polonês':'Polish Championship','Campeonato Português':'Portuguese Championship',
  'Campeonato Romeno':'Romanian Championship','Campeonato Escocês':'Scottish Championship',
  'Campeonato Sueco':'Swedish Championship','Campeonato Suíço':'Swiss Championship',
  'Campeonato Ucraniano':'Ukrainian Championship',
}
export function historicalCompetitionName(name:string,locale:Locale){return locale==='en'?genericNames[name]??name:name}
export function historicalTitleDisplay(record:Pick<TrophyRecord,'competitionName'|'titleScope'|'groupName'>,locale:Locale){
  return record.titleScope==='GROUP'?record.competitionName+' · '+(locale==='pt'?'Campeão do grupo':'Group champion')+' '+record.groupName:record.competitionName
}
