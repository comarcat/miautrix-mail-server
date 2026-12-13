using System.Text;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Http;

namespace Miautrix.Mail.ProtocolTests.Dav;

public sealed class DavXmlTests
{
    [Fact]
    public async Task Xml_reader_rejects_doctype_and_external_entities()
    {
        var context = new DefaultHttpContext();
        context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes("<!DOCTYPE x [<!ENTITY e SYSTEM 'file:///windows/win.ini'>]><x>&e;</x>"));
        await Assert.ThrowsAsync<System.Xml.XmlException>(() => DavXml.ReadAsync(context.Request, default));
    }

    [Fact]
    public async Task Xml_reader_caps_request_size()
    {
        var context = new DefaultHttpContext();
        context.Request.Body = new MemoryStream(Encoding.UTF8.GetBytes(new string('x', 65537)));
        await Assert.ThrowsAsync<InvalidDataException>(() => DavXml.ReadAsync(context.Request, default));
    }
}
