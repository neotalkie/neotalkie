const journal = require('./lib/operation-log');
App({
  session:null,
  onError(error) { journal.failure('小程序异常', String(error).split('\n')[0]); },
  onUnhandledRejection(event) { journal.failure('异步异常', event.reason); },
  replaceSession(session){
    if(this.session)this.session.close();
    this.session=session;
  },
  onHide(){this.replaceSession(null);}
});
