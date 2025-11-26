const express = require("express");
var DBAccess = require('./DBAccessLibrary');
var sqlType = require('mssql');
var app = express();


app.get("/", function(request,response){
     response.send("working Fine..!")
})

app.get("/magi", function(request,response){
    
    response.send("Response Successfull")
    getDetails();
    console.log("Started application on port %d", 8080);
    app.listen(8080, function () {

console.log("Started application on port %d", 8080);

});
})
var server = app.listen(8080, function () {
    var host=server.address().address;
    var Port=server.address().Port;

    console.log("Started application on port %d", 8080);
    
    });

async function getDetails() {
    try{
        var params = [];
        var param = [];
        param["name"] = "bookcode";
        param["type"] = sqlType.VarChar;
        param["value"] = 'czac002';
        params.push(param);
    var recDetails = await DBAccess.executeQuery('select  * from wms..WMS_mstFileDetails where fileName=@bookcode',params, DBAccess.Connectiontype.iTracks);
        if (recDetails.recordsets != undefined) {
            if (recDetails.recordset.length > 0) {
                console.log("data available")
                //throw ("iBackup Restoration Error: Current issue (" + req.query.CurrentIssue + ") already restored.");
            }
        }
    }
        catch (Error) {            
            response.send({ Error: Error, isSuccess: false });
        }
}