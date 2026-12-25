import {account} from '../shared'
import {recipeKey,validRecipe,type Recipe} from '../recipes'
import {maskLocal} from '../supplier/privacy'

export function readRecipes():Recipe[]{
  if(account)return account.read<Recipe[]>('recipes')??[]
  try{
    const raw=JSON.parse(localStorage.getItem(recipeKey)??'[]')
    return Array.isArray(raw)?raw.filter(validRecipe):[]
  }catch{return []}
}

// Freeze the eligible text library at planning time. Never send local transcripts to the planner.
export function planningRecipes(){
  const recipes=readRecipes().filter(r=>!r.base&&validRecipe(r)
    &&maskLocal(r.name)===r.name&&r.steps.every(s=>!s.value||maskLocal(s.value)===s.value)).slice(0,64)
  return recipes.length?{recipes}:{}
}
