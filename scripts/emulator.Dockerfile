# AWS publishes no image; this follows "Getting started with Docker" in the user guide.
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal
ARG PACKAGE
ADD https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/${PACKAGE} /tmp/aws-emulator.rpm
RUN rpm -i /tmp/aws-emulator.rpm && rm /tmp/aws-emulator.rpm
ENV PATH=/opt/aws-emulator/bin:$PATH
ENTRYPOINT ["aws-emulator", "-b", "0.0.0.0"]
