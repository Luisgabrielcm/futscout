'use client'
import {useState} from 'react'
import {savePersonalComparison} from '../../../lib/accounts/browserBridge'
import {useAccount} from './AccountBoundary'
import UiButton from '../UiButton'
export default function SaveComparison({locale,players,context}:{locale:'pt'|'en';players:string[];context:'GAME'|'REAL'}){const {enabled}=useAccount(),[saved,setSaved]=useState(false);if(!enabled||players.length!==2)return null;return <UiButton onClick={()=>{if(savePersonalComparison(crypto.randomUUID(),players.join(' × '),context,players))setSaved(true)}}>{saved?(locale==='en'?'Comparison saved':'Comparação salva'):(locale==='en'?'Save comparison':'Salvar comparação')}</UiButton>}
