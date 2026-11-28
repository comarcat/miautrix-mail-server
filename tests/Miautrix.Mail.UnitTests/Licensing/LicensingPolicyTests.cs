using Miautrix.Mail.Licensing;

namespace Miautrix.Mail.UnitTests.Licensing;

public sealed class LicensingPolicyTests
{
    [Fact]
    public void Fingerprint_IsStableAndUsesFixedPlaceholdersWhenHardwareIsUnreadable()
    {
        var provider = new LinuxHardwareFingerprintProvider(_ => null);
        var first = provider.Read();
        var second = provider.Read();

        Assert.Equal(first.CpuId, second.CpuId);
        Assert.Equal("miautrix-no-board", first.MotherboardSerial);
        Assert.Equal("miautrix-no-tpm", first.TpmId);
        Assert.Equal(first.MacAddressPrimary, second.MacAddressPrimary);
    }

    [Theory]
    [InlineData("community", LicenseEdition.Community)]
    [InlineData("Professional", LicenseEdition.Professional)]
    [InlineData("Enterprise", LicenseEdition.Enterprise)]
    [InlineData("MSP", LicenseEdition.MSP)]
    [InlineData("made-up", LicenseEdition.Community)]
    public void Edition_IsMappedOrDefaultsToCommunity(string name, LicenseEdition expected)
        => Assert.Equal(expected, LicenseEditionMapper.Map(name));

    [Fact]
    public void SignedCheckinInterval_IsCappedAtThirtyDays()
    {
        Assert.Equal(TimeSpan.FromDays(30), LicenseCheckinSchedule.FromSignedIntervalHours(24 * 90));
        Assert.Equal(TimeSpan.FromHours(24), LicenseCheckinSchedule.FromSignedIntervalHours(24));
    }

    [Fact]
    public void AdvancedMailFlow_IsUngated()
    {
        foreach (var edition in Enum.GetValues<LicenseEdition>())
            Assert.True(new Entitlements().Has("advanced_mail_flow"));
    }
}
