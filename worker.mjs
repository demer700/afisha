import { api } from './api.mjs'
export default {
  fetch(req,env) {
    if(new URL(req.url).pathname.startsWith('/api/'))return api(req,env)
    return Response.redirect('https://demer700.github.io/afisha/',302)
  }
}
