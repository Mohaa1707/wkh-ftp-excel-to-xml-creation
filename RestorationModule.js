
exports.Connectiontype = {
  'iTracks': '1',
  'WMS': '2',
  'iCATS': '3',
  'ICE': '4'
}

exports.excuteQuery = (resolve, reject, sqry, params, objConnectiontype) => {
  try
  {
  var sql = require("mssql");
  // config for your database
   var config;
   if (objConnectiontype == "1") {
     config = {
      user: 'itracksuser',
      password: 'SECure#06',
      server: 'is-srv140',
      database: 'iTracks',      
    };
  }
  else if(objConnectiontype == "2")
  {
    config = {
      user: 'wmsuser',
      password: 'userwms',
      server: 'is-srv140',
      database: 'wms',      
    };
  }

  sql.connect(config, (err) => {
    if (err)
    resolve(err);
    var request = new sql.Request();
    for (var i = 0; i < params.length; i++) {
      request.input(params[i].name, params[i].type, params[i].value);
    }
    request.query(sqry, function (err, result) {
      if (err) {
        //console.log(err)
        reject(err);
      }
      else
      {
        resolve(result.recordsets);
      }
      sql.close();      
      
    });
  });
}
catch(Error)
{
  reject(Error);
}
};

